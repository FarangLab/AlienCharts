import "../dist/aliencharts.css";
import {
  createAreaSeries,
  createBarSeries,
  createChartGrid,
  createLineSeries,
  createScatterSeries,
} from "../src/vanilla/index.js";

const x = Array.from({ length: 80 }, (_, index) => index);
const makeLineChart = (id, color, offset) => ({
  id,
  title: id,
  series: [createLineSeries({
    id: `${id}-series`,
    name: `${id} series`,
    color,
    x,
    y: x.map((value) => offset + Math.sin(value / 8) * 5),
  })],
});
const makeBarChart = (id, color, orientation = "vertical") => ({
  id,
  title: id,
  series: [createBarSeries({
    id: `${id}-series`,
    name: `${id} series`,
    color,
    orientation,
    x: [0, 10, 20, 30, 40, 50, 60, 70],
    y: [5, 8, -3, 11, 6, 13, 9, 7],
  })],
});
const makeAreaChart = (id, color, offset) => ({
  id,
  title: id,
  series: [createAreaSeries({
    id: `${id}-series`,
    name: `${id} series`,
    color,
    x,
    y: x.map((value) => offset + Math.cos(value / 10) * 8),
  })],
});
const makeScatterChart = (id, color, offset) => ({
  id,
  title: id,
  series: [createScatterSeries({
    id: `${id}-series`,
    name: `${id} series`,
    color,
    pointOpacity: 0.95,
    pointSize: 10,
    pointStrokeWidth: 1.4,
    x,
    y: x.map((value) => {
      const noise = Math.sin((value + 1) * 12.9898 + offset) * 43758.5453;
      return offset - 6 + Math.log1p(value) * 3.5 +
        (noise - Math.floor(noise) - 0.5) * 14;
    }),
  })],
});

const charts = [
  makeLineChart("line-first", "#38bdf8", 20),
  makeBarChart("bar-second", "#22c55e"),
  makeAreaChart("area-third", "#f59e0b", 5),
  makeScatterChart("scatter-fourth", "#a855f7", 12),
  makeLineChart("line-fifth", "#ef4444", 35),
  makeBarChart("bar-sixth", "#64748b", "horizontal"),
  makeAreaChart("area-seventh", "#14b8a6", -2),
  makeScatterChart("scatter-eighth", "#ec4899", 24),
];
const controller = createChartGrid(document.querySelector("#app"), {
  antialiasLines: true,
  charts,
  columns: 2,
  gridLines: true,
});

window.alienchartsMixedExample = {
  charts,
  controller,
  reverse() {
    controller.setCharts([...charts].reverse());
  },
};
