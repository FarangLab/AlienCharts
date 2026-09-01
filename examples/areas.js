import "../dist/aliencharts.css";
import {
  createAreaSeries,
  createChartGrid,
} from "../src/vanilla/index.js";

const x = Array.from({ length: 80 }, (_, index) => index);
const primary = createAreaSeries({
  id: "area-primary",
  name: "Primary area",
  color: "#38bdf8",
  fillOpacity: 0.3,
  x,
  y: x.map((value) => Math.sin(value / 8) * 9 + 4),
});
const comparison = createAreaSeries({
  id: "area-comparison",
  name: "Comparison area",
  color: "#a855f7",
  fillOpacity: 0.18,
  x,
  y: x.map((value) => Math.cos(value / 11) * 7 - 2),
});
const chart = {
  id: "area-chart",
  title: "Positive and negative areas",
  series: [primary, comparison],
};
const controller = createChartGrid(document.querySelector("#app"), {
  antialiasLines: true,
  charts: [chart],
  columns: 1,
  gridLines: true,
  movingAverageByChart: {
    "area-chart": { enabled: false, period: 8 },
  },
  topMarkers: [{ id: "area-marker", x: 40, title: "Area marker" }],
});

window.alienchartsAreasExample = {
  chart,
  controller,
  primary,
  append() {
    const nextX = primary.length;
    primary.append([nextX], [Math.sin(nextX / 8) * 9 + 4]);
    comparison.append([nextX], [Math.cos(nextX / 11) * 7 - 2]);
    controller.invalidate();
  },
};
