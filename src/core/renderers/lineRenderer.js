import { getOrderedSeries } from "../chartModel.js";
import { createLineSeries } from "../lodSeries.js";
import {
  createProgram,
  deleteBufferCache,
  getDynamicBuffer,
  hexToRgb,
} from "./webglUtils.js";

const AA_VERTEX_FLOAT_STRIDE = 6;
const AA_LINE_WIDTH_PX = 1.5;
const AA_EDGE_WIDTH_PX = 1;
const DASH_LENGTH_PX = 7;
const DASH_GAP_PX = 5;
const DOTTED_LENGTH_PX = 2;
const DOTTED_GAP_PX = 4;

const LINE_VERTEX_SOURCE = `#version 300 es
  in vec2 a_xy;
  uniform vec2 u_resolution;
  uniform vec4 u_rect;
  uniform vec2 u_xRange;
  uniform vec2 u_yRange;

  void main() {
    float xDenom = max(0.000000000001, abs(u_xRange.y - u_xRange.x));
    float yDenom = max(0.000000000001, abs(u_yRange.y - u_yRange.x));
    float nx = (a_xy.x - u_xRange.x) / xDenom;
    float ny = (a_xy.y - u_yRange.x) / yDenom;
    float px = u_rect.x + nx * u_rect.z;
    float py = u_rect.y + (1.0 - ny) * u_rect.w;
    vec2 clip = (vec2(px, py) / u_resolution) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  }
`;

const LINE_FRAGMENT_SOURCE = `#version 300 es
  precision highp float;
  uniform vec3 u_color;
  uniform float u_opacity;
  out vec4 outColor;

  void main() {
    outColor = vec4(u_color, u_opacity);
  }
`;

const AA_VERTEX_SOURCE = `#version 300 es
  in vec2 a_start;
  in vec2 a_end;
  in float a_side;
  in float a_along;
  uniform vec2 u_resolution;
  uniform vec4 u_rect;
  uniform vec2 u_xRange;
  uniform vec2 u_yRange;
  uniform float u_lineHalfWidth;
  uniform float u_edgeWidth;
  out float v_side;

  vec2 toPixel(vec2 value) {
    float xDenom = max(0.000000000001, abs(u_xRange.y - u_xRange.x));
    float yDenom = max(0.000000000001, abs(u_yRange.y - u_yRange.x));
    float nx = (value.x - u_xRange.x) / xDenom;
    float ny = (value.y - u_yRange.x) / yDenom;
    return vec2(
      u_rect.x + nx * u_rect.z,
      u_rect.y + (1.0 - ny) * u_rect.w
    );
  }

  void main() {
    vec2 startPx = toPixel(a_start);
    vec2 endPx = toPixel(a_end);
    vec2 delta = endPx - startPx;
    float segmentLength = max(0.000001, length(delta));
    vec2 direction = delta / segmentLength;
    vec2 normal = vec2(-direction.y, direction.x);
    float expand = u_lineHalfWidth + u_edgeWidth;
    float cap = min(expand, segmentLength * 0.5);
    vec2 px = mix(startPx, endPx, a_along)
      + direction * ((a_along * 2.0 - 1.0) * cap)
      + normal * a_side * expand;
    vec2 clip = (px / u_resolution) * 2.0 - 1.0;
    v_side = a_side;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  }
`;

const AA_FRAGMENT_SOURCE = `#version 300 es
  precision highp float;
  uniform vec3 u_color;
  uniform float u_opacity;
  uniform float u_lineHalfWidth;
  uniform float u_edgeWidth;
  in float v_side;
  out vec4 outColor;

  void main() {
    float expand = u_lineHalfWidth + u_edgeWidth;
    float distanceFromCenter = abs(v_side) * expand;
    float alpha = 1.0 - smoothstep(u_lineHalfWidth, expand, distanceFromCenter);
    outColor = vec4(u_color, alpha * u_opacity);
  }
`;

const fillSeriesPoints = ({
  vertices,
  visiblePoints,
  pointCount,
  animatedPoint,
}) => {
  const xs = visiblePoints.x;
  const ys = visiblePoints.y;
  const animIndex = animatedPoint ? animatedPoint.index : -1;
  for (let index = 0; index < pointCount; index += 1) {
    const out = index * 2;
    if (index === animIndex) {
      vertices[out] = animatedPoint.x;
      vertices[out + 1] = animatedPoint.y;
    } else {
      vertices[out] = xs[index];
      vertices[out + 1] = ys[index];
    }
  }
};

const getSinglePointSegment = ({ series, state, yRange, plot }) => {
  if (series.length !== 1) return null;
  const x = series.rawX[0];
  const y = series.rawY[0];
  if (x < state.xMin || x > state.xMax || y < yRange.minY || y > yRange.maxY) {
    return null;
  }
  const halfWidth = ((state.xMax - state.xMin) / Math.max(1, plot.width)) * 3;
  return {
    x: new Float64Array([x - halfWidth, x + halfWidth]),
    y: new Float32Array([y, y]),
    bucketSize: 1,
    pointCount: 2,
    endpoint: { x, y },
  };
};

const writeAntialiasVertex = (
  vertices,
  offset,
  sx,
  sy,
  ex,
  ey,
  side,
  along,
) => {
  vertices[offset] = sx;
  vertices[offset + 1] = sy;
  vertices[offset + 2] = ex;
  vertices[offset + 3] = ey;
  vertices[offset + 4] = side;
  vertices[offset + 5] = along;
};

const fillAntialiasSeriesSegments = ({
  vertices,
  visiblePoints,
  pointCount,
  animatedPoint,
}) => {
  const xs = visiblePoints.x;
  const ys = visiblePoints.y;
  const animIndex = animatedPoint ? animatedPoint.index : -1;
  let offset = 0;
  for (let index = 0; index < pointCount - 1; index += 1) {
    const sx = index === animIndex ? animatedPoint.x : xs[index];
    const sy = index === animIndex ? animatedPoint.y : ys[index];
    const next = index + 1;
    const ex = next === animIndex ? animatedPoint.x : xs[next];
    const ey = next === animIndex ? animatedPoint.y : ys[next];

    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, -1, 0);
    offset += AA_VERTEX_FLOAT_STRIDE;
    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, 1, 0);
    offset += AA_VERTEX_FLOAT_STRIDE;
    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, -1, 1);
    offset += AA_VERTEX_FLOAT_STRIDE;
    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, -1, 1);
    offset += AA_VERTEX_FLOAT_STRIDE;
    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, 1, 0);
    offset += AA_VERTEX_FLOAT_STRIDE;
    writeAntialiasVertex(vertices, offset, sx, sy, ex, ey, 1, 1);
    offset += AA_VERTEX_FLOAT_STRIDE;
  }
  return offset / AA_VERTEX_FLOAT_STRIDE;
};

let patternedScratch = new Float32Array(4096);

const ensurePatternedScratch = (requiredFloats) => {
  if (patternedScratch.length >= requiredFloats) return patternedScratch;
  let nextLength = patternedScratch.length;
  while (nextLength < requiredFloats) nextLength *= 2;
  const grown = new Float32Array(nextLength);
  grown.set(patternedScratch, 0);
  patternedScratch = grown;
  return patternedScratch;
};

const buildPatternedSeriesSegments = ({
  visiblePoints,
  pointCount,
  animatedPoint,
  state,
  yRange,
  plot,
  pattern,
}) => {
  const xs = visiblePoints.x;
  const ys = visiblePoints.y;
  const animIndex = animatedPoint ? animatedPoint.index : -1;
  const xSpan = state.xMax - state.xMin;
  const ySpan = yRange.maxY - yRange.minY;
  if (!xSpan || !ySpan) return { vertices: patternedScratch, count: 0 };
  const xScale = plot.width / xSpan;
  const yScale = plot.height / ySpan;
  const xMin = state.xMin;
  const maxY = yRange.maxY;
  const plotX = plot.x;
  const plotY = plot.y;

  let count = 0;
  let distance = 0;
  const lineLength = pattern[0];
  const patternLength = lineLength + pattern[1];

  for (let index = 0; index < pointCount - 1; index += 1) {
    const sx = index === animIndex ? animatedPoint.x : xs[index];
    const sy = index === animIndex ? animatedPoint.y : ys[index];
    const next = index + 1;
    const ex = next === animIndex ? animatedPoint.x : xs[next];
    const ey = next === animIndex ? animatedPoint.y : ys[next];

    const startPxX = plotX + (sx - xMin) * xScale;
    const startPxY = plotY + (maxY - sy) * yScale;
    const endPxX = plotX + (ex - xMin) * xScale;
    const endPxY = plotY + (maxY - ey) * yScale;
    const pixelLength = Math.hypot(endPxX - startPxX, endPxY - startPxY);
    if (!Number.isFinite(pixelLength) || pixelLength <= 0) continue;

    const dx = ex - sx;
    const dy = ey - sy;
    let consumed = 0;
    while (consumed < pixelLength) {
      const phase = distance % patternLength;
      const boundary =
        phase < lineLength ? lineLength - phase : patternLength - phase;
      const step = Math.min(boundary, pixelLength - consumed);
      if (phase < lineLength) {
        const t0 = consumed / pixelLength;
        const t1 = (consumed + step) / pixelLength;
        const out = ensurePatternedScratch(count + 4);
        out[count] = sx + dx * t0;
        out[count + 1] = sy + dy * t0;
        out[count + 2] = sx + dx * t1;
        out[count + 3] = sy + dy * t1;
        count += 4;
      }
      consumed += step;
      distance += step;
    }
  }
  return { vertices: patternedScratch, count };
};

const normalizeMovingAverage = (movingAverage) => {
  if (!movingAverage?.enabled) return null;
  return {
    enabled: true,
    period: Number.isFinite(Number(movingAverage.period))
      ? Math.max(1, Math.round(Number(movingAverage.period)))
      : 21,
    type: movingAverage.type === "sma" ? "sma" : "ema",
  };
};

const calculateMovingAverageChunk = ({
  sourceY,
  startIndex,
  period,
  type,
  previousAverage,
}) => {
  const out = new Float32Array(Math.max(0, sourceY.length - startIndex));
  if (!out.length) return out;
  if (type === "sma") {
    let sum = 0;
    const firstWindowStart = Math.max(0, startIndex - period + 1);
    for (let index = firstWindowStart; index < startIndex; index += 1) {
      sum += sourceY[index];
    }
    for (let index = startIndex; index < sourceY.length; index += 1) {
      sum += sourceY[index];
      const removeIndex = index - period;
      if (removeIndex >= firstWindowStart) sum -= sourceY[removeIndex];
      out[index - startIndex] = sum / Math.min(period, index + 1);
    }
    return out;
  }
  const multiplier = 2 / (period + 1);
  let previous = Number.isFinite(previousAverage)
    ? previousAverage
    : sourceY[startIndex];
  for (let index = startIndex; index < sourceY.length; index += 1) {
    previous = sourceY[index] * multiplier + previous * (1 - multiplier);
    out[index - startIndex] = previous;
  }
  return out;
};

const getMovingAverageSeriesForChart = ({
  chart,
  movingAverage,
  cache,
  drawCounter = 0,
}) => {
  const normalized = normalizeMovingAverage(movingAverage);
  if (!normalized) return [];
  return chart.series.map((series) => {
    if (!series.length) return null;
    const key =
      `${series.id}::ma:${normalized.type}:${normalized.period}`;
    const cached = cache.get(key);
    if (
      cached &&
      cached.sourceSeries === series &&
      cached.sourceLength <= series.length
    ) {
      const appendStart = cached.sourceLength;
      if (appendStart < series.length) {
        const appendedY = calculateMovingAverageChunk({
          sourceY: series.rawY.subarray(0, series.length),
          startIndex: appendStart,
          period: normalized.period,
          type: normalized.type,
          previousAverage:
            appendStart > 0 ? cached.series.rawY[appendStart - 1] : undefined,
        });
        cached.series.append(
          series.rawX.subarray(appendStart, series.length),
          appendedY,
        );
        cached.sourceLength = series.length;
      }
      cached.series.color = series.color;
      cached.series.name =
        `${series.name} ${normalized.type.toUpperCase()} ${normalized.period}`;
      cached.lastUsedDraw = drawCounter;
      return cached.series;
    }
    const movingY = calculateMovingAverageChunk({
      sourceY: series.rawY.subarray(0, series.length),
      startIndex: 0,
      period: normalized.period,
      type: normalized.type,
    });
    const movingSeries = createLineSeries({
      id: key,
      name:
        `${series.name} ${normalized.type.toUpperCase()} ${normalized.period}`,
      color: series.color,
      x: series.rawX.subarray(0, series.length),
      y: movingY,
    });
    cache.set(key, {
      sourceSeries: series,
      sourceLength: series.length,
      series: movingSeries,
      lastUsedDraw: drawCounter,
    });
    return movingSeries;
  }).filter(Boolean);
};

const getLineLocations = (gl, program) => Object.freeze({
  aXy: gl.getAttribLocation(program, "a_xy"),
  uColor: gl.getUniformLocation(program, "u_color"),
  uOpacity: gl.getUniformLocation(program, "u_opacity"),
  uRect: gl.getUniformLocation(program, "u_rect"),
  uResolution: gl.getUniformLocation(program, "u_resolution"),
  uXRange: gl.getUniformLocation(program, "u_xRange"),
  uYRange: gl.getUniformLocation(program, "u_yRange"),
});

export const createLineRenderer = (gl) => {
  const program = createProgram(
    gl,
    LINE_VERTEX_SOURCE,
    LINE_FRAGMENT_SOURCE,
  );
  const antialiasProgram = createProgram(
    gl,
    AA_VERTEX_SOURCE,
    AA_FRAGMENT_SOURCE,
  );
  const locations = getLineLocations(gl, program);
  const aaLocations = Object.freeze({
    aAlong: gl.getAttribLocation(antialiasProgram, "a_along"),
    aEnd: gl.getAttribLocation(antialiasProgram, "a_end"),
    aSide: gl.getAttribLocation(antialiasProgram, "a_side"),
    aStart: gl.getAttribLocation(antialiasProgram, "a_start"),
    uColor: gl.getUniformLocation(antialiasProgram, "u_color"),
    uOpacity: gl.getUniformLocation(antialiasProgram, "u_opacity"),
    uEdgeWidth: gl.getUniformLocation(antialiasProgram, "u_edgeWidth"),
    uLineHalfWidth:
      gl.getUniformLocation(antialiasProgram, "u_lineHalfWidth"),
    uRect: gl.getUniformLocation(antialiasProgram, "u_rect"),
    uResolution: gl.getUniformLocation(antialiasProgram, "u_resolution"),
    uXRange: gl.getUniformLocation(antialiasProgram, "u_xRange"),
    uYRange: gl.getUniformLocation(antialiasProgram, "u_yRange"),
  });
  const buffers = new Map();
  const antialiasBuffers = new Map();
  const movingAverageCache = new Map();
  let drawCounter = 0;

  const acquireBuffer = (cache, key, requiredFloats) => {
    const entry = getDynamicBuffer(gl, cache, key, requiredFloats);
    entry.lastUsedDraw = drawCounter;
    return entry;
  };

  const sweepStaleCaches = () => {
    const bufferMaxAge = Math.max(256, (buffers.size + antialiasBuffers.size) * 2);
    for (const [key, entry] of buffers) {
      if (drawCounter - (entry.lastUsedDraw || 0) > bufferMaxAge) {
        gl.deleteBuffer(entry.buffer);
        buffers.delete(key);
      }
    }
    for (const [key, entry] of antialiasBuffers) {
      if (drawCounter - (entry.lastUsedDraw || 0) > bufferMaxAge) {
        gl.deleteBuffer(entry.buffer);
        antialiasBuffers.delete(key);
      }
    }
    const maMaxAge = Math.max(256, movingAverageCache.size * 2);
    for (const [key, entry] of movingAverageCache) {
      if (drawCounter - (entry.lastUsedDraw || 0) > maMaxAge) {
        movingAverageCache.delete(key);
      }
    }
  };

  const setCommonUniforms = (
    activeLocations,
    pixelWidth,
    pixelHeight,
    scaledPlot,
    state,
    yRange,
  ) => {
    gl.uniform2f(activeLocations.uResolution, pixelWidth, pixelHeight);
    gl.uniform4f(
      activeLocations.uRect,
      scaledPlot.x,
      scaledPlot.y,
      scaledPlot.width,
      scaledPlot.height,
    );
    gl.uniform2f(activeLocations.uXRange, state.xMin, state.xMax);
    gl.uniform2f(activeLocations.uYRange, yRange.minY, yRange.maxY);
  };

  return {
    draw({
      antialiasLines,
      chart,
      descriptor,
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
    }) {
      const useAntialias = Boolean(antialiasLines);
      drawCounter += 1;
      if (drawCounter % 120 === 0) {
        sweepStaleCaches();
      }
      const activeProgram = useAntialias ? antialiasProgram : program;
      const activeLocations = useAntialias ? aaLocations : locations;
      gl.useProgram(activeProgram);
      setCommonUniforms(
        activeLocations,
        pixelWidth,
        pixelHeight,
        scaledPlot,
        state,
        yRange,
      );
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (useAntialias) {
        gl.enableVertexAttribArray(aaLocations.aStart);
        gl.enableVertexAttribArray(aaLocations.aEnd);
        gl.enableVertexAttribArray(aaLocations.aSide);
        gl.enableVertexAttribArray(aaLocations.aAlong);
        gl.uniform1f(
          aaLocations.uLineHalfWidth,
          (AA_LINE_WIDTH_PX * dpr) / 2,
        );
        gl.uniform1f(aaLocations.uEdgeWidth, AA_EDGE_WIDTH_PX * dpr);
      } else {
        gl.enableVertexAttribArray(locations.aXy);
      }

      const highlightedIdList = Array.isArray(highlightedSeriesIds)
        ? highlightedSeriesIds
        : [];
      const highlightedIds = new Set(highlightedIdList);
      const hasHighlightedSeries = highlightedIds.size > 0;
      const isHighlightedSeries = (series) =>
        highlightedIds.has(series.id) ||
        highlightedIdList.some((id) =>
          series.id.startsWith(`${id}::ma:`),
        );
      const opacityForSeries = (series) =>
        hasHighlightedSeries && !isHighlightedSeries(series) ? 0.2 : 1;
      const focusLast = (series) => {
        const ordered = [...series];
        if (!hasHighlightedSeries) return ordered;
        return [
          ...ordered.filter((entry) => !isHighlightedSeries(entry)),
          ...ordered.filter(isHighlightedSeries),
        ];
      };

      const seriesEndpoints = new Map();
      const hideBaseSeries =
        descriptor.capabilities.movingAverage &&
        Boolean(movingAverage?.enabled) &&
        Boolean(movingAverage?.hideBase);

      if (!hideBaseSeries) {
        const orderedSeries = focusLast(
          getOrderedSeries(chart, seriesOrderByChart),
        );
        orderedSeries.forEach((series) => {
          if (series.lineStyle && series.lineStyle !== "solid") return;
          let visiblePoints = series.getVisiblePoints(
            state.xMin,
            state.xMax,
            plot.width,
          );
          let singlePointEndpoint = null;
          if (visiblePoints.pointCount < 2) {
            const singlePointSegment = getSinglePointSegment({
              series,
              state,
              yRange,
              plot,
            });
            if (!singlePointSegment) return;
            visiblePoints = singlePointSegment;
            singlePointEndpoint = singlePointSegment.endpoint;
          }
          const animatedPoint = singlePointEndpoint
            ? null
            : getAppendAnimatedPoint({
                seriesId: series.id,
                visiblePoints,
                now,
              });
          const pointCount =
            animatedPoint?.pointCount ?? visiblePoints.pointCount;
          if (animatedPoint) {
            seriesEndpoints.set(series.id, {
              x: animatedPoint.x,
              y: animatedPoint.y,
            });
          } else if (singlePointEndpoint) {
            seriesEndpoints.set(series.id, singlePointEndpoint);
          }
          const [r, g, b] = hexToRgb(series.color);
          gl.uniform3f(activeLocations.uColor, r, g, b);
          gl.uniform1f(activeLocations.uOpacity, opacityForSeries(series));

          if (useAntialias) {
            const requiredFloats =
              Math.max(0, pointCount - 1) *
              6 *
              AA_VERTEX_FLOAT_STRIDE;
            const entry = acquireBuffer(
              antialiasBuffers,
              series.id,
              requiredFloats,
            );
            const drawVertexCount = fillAntialiasSeriesSegments({
              vertices: entry.vertices,
              visiblePoints,
              pointCount,
              animatedPoint,
            });
            const stride =
              AA_VERTEX_FLOAT_STRIDE * Float32Array.BYTES_PER_ELEMENT;
            gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
            gl.vertexAttribPointer(
              aaLocations.aStart,
              2,
              gl.FLOAT,
              false,
              stride,
              0,
            );
            gl.vertexAttribPointer(
              aaLocations.aEnd,
              2,
              gl.FLOAT,
              false,
              stride,
              2 * Float32Array.BYTES_PER_ELEMENT,
            );
            gl.vertexAttribPointer(
              aaLocations.aSide,
              1,
              gl.FLOAT,
              false,
              stride,
              4 * Float32Array.BYTES_PER_ELEMENT,
            );
            gl.vertexAttribPointer(
              aaLocations.aAlong,
              1,
              gl.FLOAT,
              false,
              stride,
              5 * Float32Array.BYTES_PER_ELEMENT,
            );
            gl.bufferSubData(
              gl.ARRAY_BUFFER,
              0,
              entry.vertices,
              0,
              drawVertexCount * AA_VERTEX_FLOAT_STRIDE,
            );
            gl.drawArrays(gl.TRIANGLES, 0, drawVertexCount);
            return;
          }

          const entry = acquireBuffer(
            buffers,
            series.id,
            pointCount * 2,
          );
          fillSeriesPoints({
            vertices: entry.vertices,
            visiblePoints,
            pointCount,
            animatedPoint,
          });
          gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
          gl.vertexAttribPointer(locations.aXy, 2, gl.FLOAT, false, 0, 0);
          gl.bufferSubData(
            gl.ARRAY_BUFFER,
            0,
            entry.vertices,
            0,
            pointCount * 2,
          );
          gl.drawArrays(gl.LINE_STRIP, 0, pointCount);
        });

        const patternedSeries = orderedSeries.filter(
          (series) =>
            series.lineStyle === "dashed" ||
            series.lineStyle === "dotted",
        );
        if (patternedSeries.length) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(program);
          gl.enableVertexAttribArray(locations.aXy);
          setCommonUniforms(
            locations,
            pixelWidth,
            pixelHeight,
            scaledPlot,
            state,
            yRange,
          );
          patternedSeries.forEach((series) => {
            let visiblePoints = series.getVisiblePoints(
              state.xMin,
              state.xMax,
              plot.width,
            );
            let singlePointEndpoint = null;
            if (visiblePoints.pointCount < 2) {
              const singlePointSegment = getSinglePointSegment({
                series,
                state,
                yRange,
                plot,
              });
              if (!singlePointSegment) return;
              visiblePoints = singlePointSegment;
              singlePointEndpoint = singlePointSegment.endpoint;
            }
            const animatedPoint = singlePointEndpoint
              ? null
              : getAppendAnimatedPoint({
                  seriesId: series.id,
                  visiblePoints,
                  now,
                });
            const pointCount =
              animatedPoint?.pointCount ?? visiblePoints.pointCount;
            if (animatedPoint) {
              seriesEndpoints.set(series.id, {
                x: animatedPoint.x,
                y: animatedPoint.y,
              });
            } else if (singlePointEndpoint) {
              seriesEndpoints.set(series.id, singlePointEndpoint);
            }
            const { vertices, count } = buildPatternedSeriesSegments({
              visiblePoints,
              pointCount,
              animatedPoint,
              state,
              yRange,
              plot,
              pattern:
                series.lineStyle === "dotted"
                  ? [DOTTED_LENGTH_PX, DOTTED_GAP_PX]
                  : [DASH_LENGTH_PX, DASH_GAP_PX],
            });
            if (count < 4) return;
            const [r, g, b] = hexToRgb(series.color);
            gl.uniform3f(locations.uColor, r, g, b);
            gl.uniform1f(locations.uOpacity, opacityForSeries(series));
            const entry = acquireBuffer(buffers, series.id, count);
            entry.vertices.set(vertices.subarray(0, count), 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
            gl.vertexAttribPointer(locations.aXy, 2, gl.FLOAT, false, 0, 0);
            gl.bufferSubData(
              gl.ARRAY_BUFFER,
              0,
              entry.vertices,
              0,
              count,
            );
            gl.drawArrays(gl.LINES, 0, count / 2);
          });
        }
      }

      const movingSeries = getMovingAverageSeriesForChart({
        chart,
        movingAverage: descriptor.capabilities.movingAverage
          ? movingAverage
          : null,
        cache: movingAverageCache,
        drawCounter,
      });
      if (movingSeries.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(program);
        gl.enableVertexAttribArray(locations.aXy);
        setCommonUniforms(
          locations,
          pixelWidth,
          pixelHeight,
          scaledPlot,
          state,
          yRange,
        );
        getOrderedSeries(
          { ...chart, series: movingSeries },
          seriesOrderByChart,
        ).forEach((series) => {
          const visiblePoints = series.getVisiblePoints(
            state.xMin,
            state.xMax,
            plot.width,
          );
          if (visiblePoints.pointCount < 2) return;
          const { vertices, count } = buildPatternedSeriesSegments({
            visiblePoints,
            pointCount: visiblePoints.pointCount,
            state,
            yRange,
            plot,
            pattern: [DASH_LENGTH_PX, DASH_GAP_PX],
          });
          if (count < 4) return;
          const entry = acquireBuffer(buffers, series.id, count);
          entry.vertices.set(vertices.subarray(0, count), 0);
          const [r, g, b] = hexToRgb(series.color);
          gl.uniform3f(locations.uColor, r, g, b);
          gl.uniform1f(locations.uOpacity, opacityForSeries(series));
          gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
          gl.vertexAttribPointer(locations.aXy, 2, gl.FLOAT, false, 0, 0);
          gl.bufferSubData(
            gl.ARRAY_BUFFER,
            0,
            entry.vertices,
            0,
            count,
          );
          gl.drawArrays(gl.LINES, 0, count / 2);
        });
      }
      gl.disable(gl.BLEND);
      return { seriesEndpoints };
    },

    destroy() {
      deleteBufferCache(gl, buffers);
      deleteBufferCache(gl, antialiasBuffers);
      movingAverageCache.clear();
      gl.deleteProgram(program);
      gl.deleteProgram(antialiasProgram);
    },
  };
};
