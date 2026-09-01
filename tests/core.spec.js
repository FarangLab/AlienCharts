import { expect, test } from "@playwright/test";
import { createCoordinateTransform } from "../src/core/coordinateTransform.js";
import {
  getChartCategories,
  getCategoryLabel,
  getSeriesType,
  resolveChartDescriptor,
} from "../src/core/chartModel.js";
import {
  applyRectangleZoom,
  getInitialView,
  getMinimumCategorySpan,
  getYRange,
  formatValueWithMaxDigits,
} from "../src/core/chartRenderer.js";
import {
  createAreaSeries,
  createBarSeries,
  createLineSeries,
  createSeries,
} from "../src/core/lodSeries.js";

const plot = { x: 10, y: 20, width: 200, height: 100 };
const categoryRange = { min: 0, max: 10 };
const valueRange = { min: -5, max: 15 };

test("latest-value formatting limits displayed numeric digits", () => {
  const format = (value) => String(value);
  expect(formatValueWithMaxDigits(0.01234, format, 3)).toBe("0.01");
  expect(formatValueWithMaxDigits(100.2, format, 3)).toBe("100");
  expect(formatValueWithMaxDigits(1.996, format, 3)).toBe("2");
  expect(formatValueWithMaxDigits(-12.56, format, 3)).toBe("-12.6");
  expect(
    formatValueWithMaxDigits(87.65, (value) => `${value}%`, 3),
  ).toBe("87.7%");
  expect(formatValueWithMaxDigits(0.01234, format, null)).toBe("0.01234");
});

test("coordinate transforms preserve semantic coordinates in both orientations", () => {
  const point = { x: 2.5, y: 10 };
  const vertical = createCoordinateTransform({
    orientation: "vertical",
    categoryRange,
    valueRange,
    plot,
  });
  expect(vertical.dataToScreen(point)).toEqual({ x: 60, y: 45 });
  expect(vertical.screenToData(vertical.dataToScreen(point))).toEqual(point);
  expect(vertical.categoryDragDelta(
    { x: 10, y: 20 },
    { x: 30, y: 50 },
  )).toBe(1);
  expect(vertical.valueOffsetDelta(
    { x: 10, y: 20 },
    { x: 30, y: 50 },
  )).toBe(6);

  const horizontal = createCoordinateTransform({
    orientation: "horizontal",
    categoryRange,
    valueRange,
    plot,
  });
  expect(horizontal.dataToScreen(point)).toEqual({ x: 160, y: 45 });
  expect(horizontal.screenToData(horizontal.dataToScreen(point))).toEqual(point);
  expect(horizontal.categoryDragDelta(
    { x: 10, y: 20 },
    { x: 30, y: 50 },
  )).toBe(3);
  expect(horizontal.valueOffsetDelta(
    { x: 10, y: 20 },
    { x: 30, y: 50 },
  )).toBe(-2);
});

test("rectangle zoom makes the selected domain fill the plot", () => {
  const chart = {
    id: "rectangle-zoom",
    series: [createLineSeries({
      id: "line",
      x: [0, 25, 50, 75, 100],
      y: [0, 25, 50, 75, 100],
    })],
  };

  for (const [orientation, expected] of [
    ["vertical", { xMin: 20, xMax: 25, minY: 50, maxY: 75 }],
    ["horizontal", { xMin: 20, xMax: 70, minY: 45, maxY: 47.5 }],
  ]) {
    const viewStates = new Map([[chart.id, { xMin: 0, xMax: 100 }]]);
    const yBaseRanges = new Map([[chart.id, { minY: 0, maxY: 100 }]]);
    const yScales = new Map([[chart.id, 0.5]]);
    const yOffsets = new Map([[chart.id, 10]]);
    const manualScales = new Set();

    expect(applyRectangleZoom({
      chart,
      descriptor: { ...resolveChartDescriptor(chart), orientation },
      plot,
      start: { x: 50, y: 40 },
      end: { x: 60, y: 90 },
      viewStateRef: { current: viewStates },
      yBaseRangeRef: { current: yBaseRanges },
      yScaleRef: { current: yScales },
      yCenterOffsetRef: { current: yOffsets },
      yManualScaleRef: { current: manualScales },
    })).toBe(true);
    expect(viewStates.get(chart.id)).toEqual({
      xMin: expected.xMin,
      xMax: expected.xMax,
    });
    expect(yBaseRanges.get(chart.id)).toEqual({
      minY: expected.minY,
      maxY: expected.maxY,
    });
    expect(yScales.get(chart.id)).toBe(1);
    expect(yOffsets.get(chart.id)).toBe(0);
    expect(manualScales.has(chart.id)).toBe(true);
  }
});

test("chart descriptors validate types and expose feature capabilities", () => {
  expect(createSeries).toBe(createLineSeries);
  const line = createLineSeries({ id: "line", x: [0], y: [1] });
  const taggedLine = createLineSeries({
    id: "tagged-line",
    tags: [
      { label: "★ Top performer", tone: "success" },
      "Baseline",
    ],
    x: [0],
    y: [1],
  });
  const dashedLine = createLineSeries({
    id: "dashed-line",
    lineStyle: "dashed",
    x: [0],
    y: [1],
  });
  const dottedLine = createLineSeries({
    id: "dotted-line",
    lineStyle: "dotted",
    x: [0],
    y: [1],
  });
  const bar = createBarSeries({
    id: "bar",
    orientation: "horizontal",
    x: [0],
    y: [1],
  });
  const area = createAreaSeries({
    id: "area",
    x: [0, 1],
    y: [1, 2],
  });
  const lineDescriptor = resolveChartDescriptor({
    id: "line-chart",
    series: [line],
  });
  expect(lineDescriptor).toMatchObject({
    type: "line",
    orientation: "vertical",
    capabilities: {
      appendAnimation: true,
      drawings: true,
      movingAverage: true,
    },
  });
  expect(line.lineStyle).toBe("solid");
  expect(taggedLine.tags).toEqual([
    { label: "★ Top performer", tone: "success" },
    "Baseline",
  ]);
  expect(dashedLine.lineStyle).toBe("dashed");
  expect(dottedLine.lineStyle).toBe("dotted");
  expect(() =>
    createLineSeries({ id: "invalid-style", lineStyle: "wavy" }),
  ).toThrow(
    'LineSeries lineStyle must be "solid", "dashed", or "dotted"',
  );
  const barDescriptor = resolveChartDescriptor({
    id: "bar-chart",
    series: [bar],
  });
  expect(barDescriptor).toMatchObject({
    type: "bar",
    orientation: "horizontal",
    rangeIncludesZero: true,
    capabilities: {
      appendAnimation: false,
      drawings: false,
      movingAverage: false,
    },
  });
  const areaDescriptor = resolveChartDescriptor({
    id: "area-chart",
    series: [area],
  });
  expect(areaDescriptor).toMatchObject({
    type: "area",
    orientation: "vertical",
    rangeIncludesZero: true,
    capabilities: {
      appendAnimation: true,
      drawings: true,
      latestValue: true,
      markers: true,
      movingAverage: true,
    },
  });
  expect(area.fillOpacity).toBe(0.25);
  expect(createAreaSeries({
    id: "custom-area",
    fillOpacity: 0.6,
  }).fillOpacity).toBe(0.6);
  for (const fillOpacity of [-0.1, 1.1, Infinity, NaN]) {
    expect(() => createAreaSeries({
      id: "invalid-area",
      fillOpacity,
    })).toThrow("fillOpacity must be a finite number between 0 and 1");
  }
  expect(getSeriesType({ id: "legacy" })).toBe("line");
  expect(() => getSeriesType({ type: "scatter" })).toThrow(
    'Unknown AlienCharts series type: "scatter"',
  );
  expect(() => resolveChartDescriptor({
    id: "mixed",
    series: [line, bar],
  })).toThrow("cannot mix line and bar series");
  expect(() => resolveChartDescriptor({
    id: "mixed-area",
    series: [line, area],
  })).toThrow("cannot mix line and area series");
});

test("chart categories support indexed and explicitly positioned labels", () => {
  const chart = {
    id: "categories",
    categories: [
      "Gemini 3.5",
      "GPT-5.6",
      { value: 4, label: "Claude 4.5" },
    ],
    series: [],
  };
  expect(resolveChartDescriptor(chart).categorical).toBe(true);
  expect(getChartCategories(chart)).toEqual([
    { value: 0, label: "Gemini 3.5" },
    { value: 1, label: "GPT-5.6" },
    { value: 4, label: "Claude 4.5" },
  ]);
  expect(getCategoryLabel(chart, 4)).toBe("Claude 4.5");
  expect(getCategoryLabel(chart, 2)).toBeUndefined();
  expect(getInitialView(chart)).toEqual({ xMin: -0.5, xMax: 5.5 });
  expect(getMinimumCategorySpan(chart)).toBe(1);
  expect(() => resolveChartDescriptor({
    id: "duplicates",
    categories: [
      { value: 1, label: "First" },
      { value: 1, label: "Second" },
    ],
    series: [],
  })).toThrow("duplicate category value 1");
});

test("line, area, and bar range policies remain distinct", () => {
  const positiveLine = createLineSeries({
    id: "line",
    x: [0, 1],
    y: [10, 20],
  });
  const positiveBar = createBarSeries({
    id: "bar",
    x: [0, 1],
    y: [10, 20],
  });
  const positiveArea = createAreaSeries({
    id: "area",
    x: [0, 1],
    y: [10, 20],
  });
  const lineChart = { id: "line", series: [positiveLine] };
  const barChart = { id: "bar", series: [positiveBar] };
  const areaChart = { id: "area", series: [positiveArea] };
  expect(getYRange(lineChart, 0, 1, 100).minY).toBeGreaterThan(0);
  expect(getYRange(areaChart, 0, 1, 100).minY).toBe(0);
  expect(getYRange(barChart, 0, 1, 100).minY).toBe(0);

  const emptyFixed = {
    id: "empty",
    series: [],
    yRange: { min: -2, max: 2 },
  };
  expect(getYRange(emptyFixed, 0, 1, 100)).toMatchObject({
    minY: -2,
    maxY: 2,
  });
});
