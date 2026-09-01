import { getOrderedSeries } from "../chartModel.js";
import { createLineRenderer } from "./lineRenderer.js";
import {
  createProgram,
  deleteBufferCache,
  getDynamicBuffer,
  hexToRgb,
} from "./webglUtils.js";

const VERTEX_SOURCE = `#version 300 es
  in vec2 a_xy;
  uniform vec2 u_resolution;
  uniform vec4 u_rect;
  uniform vec2 u_xRange;
  uniform vec2 u_yRange;
  uniform float u_pointSize;

  void main() {
    float xDenom = max(0.000000000001, abs(u_xRange.y - u_xRange.x));
    float yDenom = max(0.000000000001, abs(u_yRange.y - u_yRange.x));
    float nx = (a_xy.x - u_xRange.x) / xDenom;
    float ny = (a_xy.y - u_yRange.x) / yDenom;
    float px = u_rect.x + nx * u_rect.z;
    float py = u_rect.y + (1.0 - ny) * u_rect.w;
    vec2 clip = (vec2(px, py) / u_resolution) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
    gl_PointSize = u_pointSize;
  }
`;

const FRAGMENT_SOURCE = `#version 300 es
  precision highp float;
  uniform vec3 u_color;
  uniform float u_opacity;
  uniform vec3 u_strokeColor;
  uniform float u_strokeRatio;
  out vec4 outColor;

  void main() {
    float distanceFromCenter = length(gl_PointCoord * 2.0 - 1.0);
    float edgeWidth = max(fwidth(distanceFromCenter), 0.01);
    float alpha = 1.0 - smoothstep(1.0 - edgeWidth, 1.0, distanceFromCenter);
    if (alpha <= 0.0) discard;
    float innerRadius = clamp(1.0 - u_strokeRatio, 0.0, 1.0);
    float fillMix = 1.0 - smoothstep(
      innerRadius - edgeWidth,
      innerRadius + edgeWidth,
      distanceFromCenter
    );
    outColor = vec4(mix(u_strokeColor, u_color, fillMix), u_opacity * alpha);
  }
`;

const fillPointVertices = ({
  vertices,
  visiblePoints,
  pointCount,
  animatedPoint,
}) => {
  for (let index = 0; index < pointCount; index += 1) {
    const source =
      animatedPoint && index === animatedPoint.index
        ? animatedPoint
        : { x: visiblePoints.x[index], y: visiblePoints.y[index] };
    vertices[index * 2] = source.x;
    vertices[index * 2 + 1] = source.y;
  }
};

export const createScatterRenderer = (gl) => {
  const program = createProgram(gl, VERTEX_SOURCE, FRAGMENT_SOURCE);
  const movingAverageRenderer = createLineRenderer(gl);
  const buffers = new Map();
  const pointSizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  const minimumPointSize = Number(pointSizeRange?.[0]) || 1;
  const maximumPointSize = Number(pointSizeRange?.[1]) || 1;
  const locations = Object.freeze({
    aXy: gl.getAttribLocation(program, "a_xy"),
    uColor: gl.getUniformLocation(program, "u_color"),
    uOpacity: gl.getUniformLocation(program, "u_opacity"),
    uPointSize: gl.getUniformLocation(program, "u_pointSize"),
    uRect: gl.getUniformLocation(program, "u_rect"),
    uResolution: gl.getUniformLocation(program, "u_resolution"),
    uStrokeColor: gl.getUniformLocation(program, "u_strokeColor"),
    uStrokeRatio: gl.getUniformLocation(program, "u_strokeRatio"),
    uXRange: gl.getUniformLocation(program, "u_xRange"),
    uYRange: gl.getUniformLocation(program, "u_yRange"),
  });

  return {
    draw(payload) {
      const {
        chart,
        dpr,
        getAppendAnimatedPoint,
        highlightedSeriesIds,
        movingAverage,
        now,
        pixelHeight,
        pixelWidth,
        plot,
        scaledPlot,
        seriesOrderByChart,
        state,
        yRange,
      } = payload;
      const seriesEndpoints = new Map();
      const hideBaseSeries =
        Boolean(movingAverage?.enabled) && Boolean(movingAverage?.hideBase);

      if (!hideBaseSeries) {
        gl.useProgram(program);
        gl.enableVertexAttribArray(locations.aXy);
        gl.uniform2f(locations.uResolution, pixelWidth, pixelHeight);
        gl.uniform4f(
          locations.uRect,
          scaledPlot.x,
          scaledPlot.y,
          scaledPlot.width,
          scaledPlot.height,
        );
        gl.uniform2f(locations.uXRange, state.xMin, state.xMax);
        gl.uniform2f(locations.uYRange, yRange.minY, yRange.maxY);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        const highlightedIds = new Set(
          Array.isArray(highlightedSeriesIds) ? highlightedSeriesIds : [],
        );
        const hasHighlightedSeries = highlightedIds.size > 0;
        const orderedSeries = getOrderedSeries(chart, seriesOrderByChart);
        const drawOrder = hasHighlightedSeries
          ? [
              ...orderedSeries.filter((series) =>
                !highlightedIds.has(series.id)),
              ...orderedSeries.filter((series) =>
                highlightedIds.has(series.id)),
            ]
          : orderedSeries;

        drawOrder.forEach((series) => {
          const visiblePoints = series.getVisiblePoints(
            state.xMin,
            state.xMax,
            plot.width,
          );
          if (!visiblePoints.pointCount) return;
          const animatedPoint = getAppendAnimatedPoint({
            seriesId: series.id,
            visiblePoints,
            now,
          });
          const pointCount =
            animatedPoint?.pointCount ?? visiblePoints.pointCount;
          if (!pointCount) return;
          if (animatedPoint) {
            seriesEndpoints.set(series.id, {
              x: animatedPoint.x,
              y: animatedPoint.y,
            });
          }
          const entry = getDynamicBuffer(
            gl,
            buffers,
            series.id,
            pointCount * 2,
          );
          fillPointVertices({
            vertices: entry.vertices,
            visiblePoints,
            pointCount,
            animatedPoint,
          });
          const [r, g, b] = hexToRgb(series.color);
          const [strokeR, strokeG, strokeB] = hexToRgb(
            series.pointStrokeColor,
          );
          const highlightOpacity =
            hasHighlightedSeries && !highlightedIds.has(series.id) ? 0.2 : 1;
          const pointSize = Math.min(
            maximumPointSize,
            Math.max(minimumPointSize, series.pointSize * dpr),
          );
          gl.uniform3f(locations.uColor, r, g, b);
          gl.uniform3f(locations.uStrokeColor, strokeR, strokeG, strokeB);
          gl.uniform1f(
            locations.uStrokeRatio,
            Math.min(1, (series.pointStrokeWidth * dpr * 2) / pointSize),
          );
          gl.uniform1f(
            locations.uOpacity,
            series.pointOpacity * highlightOpacity,
          );
          gl.uniform1f(locations.uPointSize, pointSize);
          gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
          gl.vertexAttribPointer(locations.aXy, 2, gl.FLOAT, false, 0, 0);
          gl.bufferSubData(
            gl.ARRAY_BUFFER,
            0,
            entry.vertices,
            0,
            pointCount * 2,
          );
          gl.drawArrays(gl.POINTS, 0, pointCount);
        });
        gl.disable(gl.BLEND);
      }

      if (movingAverage?.enabled) {
        movingAverageRenderer.draw({
          ...payload,
          movingAverage: { ...movingAverage, hideBase: true },
        });
      }
      return { seriesEndpoints };
    },

    destroy() {
      deleteBufferCache(gl, buffers);
      movingAverageRenderer.destroy();
      gl.deleteProgram(program);
    },
  };
};
