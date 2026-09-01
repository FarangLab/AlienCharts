import "../dist/aliencharts.css";
import {
  createChartGrid,
  createScatterSeries,
} from "../src/vanilla/index.js";

const x = Array.from({ length: 100 }, (_, index) => index);
const fractionalPart = (value) => value - Math.floor(value);
const scatterValue = (index, baseline, seed) => {
  const noiseA = fractionalPart(
    Math.sin((index + 1) * 12.9898 + seed) * 43758.5453,
  );
  const noiseB = fractionalPart(
    Math.sin((index + 1) * 78.233 + seed * 1.7) * 24634.6345,
  );
  const trend = Math.log1p(index) * 4;
  return baseline - 8 + trend + (noiseA - 0.5) * 14 +
    (noiseB > 0.9 ? (noiseB - 0.9) * 70 : 0);
};
const primary = createScatterSeries({
  id: "scatter-primary",
  name: "Primary scatter",
  color: "#38bdf8",
  pointOpacity: 0.95,
  pointSize: 11,
  pointStrokeWidth: 1.5,
  x,
  y: x.map((value) => scatterValue(value, 15, 3)),
});
const comparison = createScatterSeries({
  id: "scatter-comparison",
  name: "Comparison scatter",
  color: "#a855f7",
  pointOpacity: 0.9,
  pointSize: 9,
  pointStrokeWidth: 1.5,
  x,
  y: x.map((value) => scatterValue(value, 8, 11)),
});
const chart = {
  id: "scatter-chart",
  title: "Dense scatter series",
  series: [primary, comparison],
};
const controller = createChartGrid(document.querySelector("#app"), {
  charts: [chart],
  columns: 1,
  gridLines: true,
  movingAverageByChart: {
    "scatter-chart": { enabled: false, period: 8 },
  },
  topMarkers: [{ id: "scatter-marker", x: 50, title: "Scatter marker" }],
});

window.alienchartsScatterExample = {
  chart,
  controller,
  primary,
  append() {
    const nextX = primary.length;
    primary.append([nextX], [scatterValue(nextX, 15, 3)]);
    comparison.append([nextX], [scatterValue(nextX, 8, 11)]);
    controller.invalidate();
  },
};
