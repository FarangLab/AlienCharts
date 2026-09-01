<h1 align="center">
  <img src="./assets/aliencharts_logo_small.png" alt="AlienCharts logo" width="88" height="88"><br>
  <img src="./assets/aliencharts_title.svg" alt="AlienCharts" height="42">
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/aliencharts"><img alt="npm version" src="https://img.shields.io/npm/v/aliencharts?style=flat-square"></a>
  <a href="https://www.npmjs.com/package/aliencharts"><img alt="npm downloads" src="https://img.shields.io/npm/dm/aliencharts?style=flat-square"></a>
  <a href="https://faranglab.github.io/AlienCharts/"><img alt="Live demo" src="https://img.shields.io/badge/demo-live-brightgreen?style=flat-square"></a>
  <a href="https://github.com/FarangLab/AlienCharts/actions/workflows/ci.yml"><img alt="Build and tests status" src="https://img.shields.io/github/actions/workflow/status/FarangLab/AlienCharts/ci.yml?branch=main&amp;label=build%20%26%20tests&amp;style=flat-square"></a>
</p>

GPU-rendered chart grid for multi-metric dashboards — such as monitoring AI training runs, where you need many live-updating charts with millions of points each.

By rendering every series with WebGL, AlienCharts keeps dense chart grids smooth where SVG/Canvas libraries stall.

[Open the live interactive demo](https://faranglab.github.io/AlienCharts/)

> **Note:** AlienCharts currently supports **line charts**, **bar charts**, **area charts** and **scatter charts**. Other chart types may be added in the future.

![AlienCharts chart grid example](./assets/chartgrid.png)

![AlienCharts chart drawings example](./assets/chartdrawings.png)

## Features

- **High performance** — render many metrics in a grid with millions of points each, all drawn through a single shared WebGL context.
- **Live data** — append points to a series and the chart follows the latest values.
- **Level of Detail (LOD)** — each zoom level draws only the points it needs.
- **Chart interactions** — crosshair, zoom, pan, fullscreen mode, drawings, and moving averages. All have their own hotkeys.

## Installation

```bash
npm install aliencharts
```

Import the self-contained stylesheet once:

```js
import "aliencharts/styles.css";
```

Dark mode follows a `.dark` class on any ancestor element (e.g. `<html class="dark">`).

## React

If you use React in your application, import the React entry point:

```jsx
import { useRef, useState } from "react";
import "aliencharts/styles.css";
import { ChartGrid, createLineSeries } from "aliencharts/react";

const series = createLineSeries({
  id: "run-1",
  x: [0, 1, 2, 3, 4],
  y: [2.5, 1.9, 1.4, 1.1, 0.9],
});

export default function Dashboard() {
  const gridRef = useRef(null);
  const [dataRevision, setDataRevision] = useState(0);

  const append = () => {
    series.append([series.length], [Math.random()]);
    setDataRevision((value) => value + 1);
  };

  return (
    <div style={{ height: "100vh" }}>
      <button onClick={append}>Append</button>
      <ChartGrid
        ref={gridRef}
        charts={[{ id: "loss", title: "train/loss", series: [series] }]}
        dataRevision={dataRevision}
      />
    </div>
  );
}
```

See the [live interactive demo](https://faranglab.github.io/AlienCharts/) or
its [React source](https://github.com/FarangLab/AlienCharts/blob/main/examples/DemoPage.jsx)
for a larger controlled-state example.

## Vanilla Web

```html
<div id="charts" style="height: 100vh"></div>
```

```js
import "aliencharts/styles.css";
import { createChartGrid, createLineSeries } from "aliencharts/vanilla";

const series = createLineSeries({
  id: "run-1",
  name: "Run 1",
  color: "#38bdf8",
  x: [0, 1, 2, 3, 4],
  y: [2.5, 1.9, 1.4, 1.1, 0.9],
});

const grid = createChartGrid(document.querySelector("#charts"), {
  charts: [{ id: "loss", title: "train/loss", series: [series] }],
  columns: 2,
});

// Stream data into an existing series and schedule a render.
series.append([5, 6], [0.8, 0.72]);
grid.invalidate();

grid.setOptions({ columns: 3, followLatest: true });
grid.jumpToLatest();

// Release DOM listeners, observers, animation frames, and WebGL resources.
grid.destroy();
```

`createChartGrid()` returns:

| Method | Description |
| --- | --- |
| `setOptions(partialOptions)` | Update formatting, controls, callbacks, state, or layout. |
| `setCharts(charts)` | Replace the chart array and reconcile chart/GPU state. |
| `invalidate()` | Notify the grid after appending or mutating series data. |
| `jumpToLatest(chartId?)` | Move one chart, or every chart, to its latest values. |
| `scrollToTop(options?)` | Scroll the grid container to the top. |
| `destroy()` | Dispose the controller. |

See the [Vanilla Web example source](https://github.com/FarangLab/AlienCharts/blob/main/examples/vanilla.js) for a more complete setup.

### CDN / script tag

For browser use without npm or a bundler, load the stylesheet and standalone
build from jsDelivr. Replace `VERSION_TAG` with the latest published version:

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/aliencharts@VERSION_TAG/dist/aliencharts.css"
>

<div id="charts" style="height: 100vh"></div>

<script src="https://cdn.jsdelivr.net/npm/aliencharts@VERSION_TAG/dist/aliencharts.global.min.js"></script>
<script>
  const series = AlienCharts.createLineSeries({
    id: "run-1",
    x: [0, 1, 2, 3],
    y: [2.5, 1.9, 1.4, 1.1],
  });

  const grid = AlienCharts.createChartGrid(
    document.querySelector("#charts"),
    {
      charts: [{
        id: "loss",
        title: "train/loss",
        series: [series],
      }],
    },
  );
</script>
```

## Data API

Framework-neutral data helpers are also available from the package root:

### Line series

```js
import { createLineSeries, createMockCharts, LineSeries } from "aliencharts";
```

`createLineSeries(options)` accepts an id, optional name/color, X/Y arrays or
typed arrays, an optional maximum LOD level count, and `lineStyle` set to
`"solid"`, `"dashed"`, or `"dotted"`. Its
`append(xValues, yValues)` method efficiently extends the typed backing arrays.
The existing `createSeries(options)` API remains available as a
backward-compatible alias.

### Area series

Use `createAreaSeries()` for unstacked areas filled to zero.

```js
import { createAreaSeries } from "aliencharts";

const utilization = createAreaSeries({
  id: "utilization",
  color: "#38bdf8",
  fillOpacity: 0.3,
  x: [0, 1, 2, 3, 4],
  y: [4, 7, -2, 9, 5],
});
```

`fillOpacity` defaults to `0.25` and accepts values from `0` through `1`.

### Scatter series

Use `createScatterSeries()` for GPU-rendered circular points.

```js
import { createScatterSeries } from "aliencharts";

const samples = createScatterSeries({
  id: "samples",
  color: "#a855f7",
  pointSize: 7,
  pointOpacity: 0.65,
  pointStrokeColor: "#111827",
  pointStrokeWidth: 1.5,
  x: [0, 1, 1, 2, 3],
  y: [4, 7, 5, 9, 6],
});
```

### Bar series

Use `createBarSeries()` for grouped GPU-rendered bars. The data meaning is the
same in both orientations: `x` is the numeric category position and `y` is the
value.

```js
import { createBarSeries } from "aliencharts";

const vertical = createBarSeries({
  id: "revenue",
  x: [0, 1, 2, 3],
  y: [12, 18, -4, 25],
});

const horizontal = createBarSeries({
  id: "latency",
  orientation: "horizontal",
  x: [0, 1, 2, 3],
  y: [40, 65, 32, 80],
});
```

Multiple bar series in one chart are grouped in series order. Every series in a
chart must use the same orientation.

## Chart configuration

Charts have the shape `{ id, title, series }` and may additionally define
`pinned`, `categories`, `xAxisLabel`, and a fixed `{ min, max }` Y range.

### Categories

Add `categories` to the chart to display text labels at bar positions. String
entries use their array index as the numeric X value:

```js
const models = ["Gemini 3.5", "GPT-5.6", "Claude 4.5"];

const chart = {
  id: "model-scores",
  title: "Model scores",
  categories: models,
  xAxisLabel: "MODEL",
  series: [createBarSeries({
    id: "score",
    x: models.map((_, index) => index),
    y: [82, 91, 87],
  })],
};
```

For sparse or non-indexed numeric X values, use
`{ value: number, label: string }` entries instead.

### Common options

| Option | Default | Chart types | Description |
| --- | --- | --- | --- |
| `charts` | required | All | Chart objects to render. |
| `columns` | `2` | All | Responsive grid column count. |
| `initialVisiblePoints` | all | All | Initial X window size. |
| `backgroundColor` | `#f5f9ff` | All | Chart background. |
| `antialiasLines` | `false` | Line, Area | GPU-expanded antialiased lines. |
| `gridLines` | `false` | All | Boolean or `{ xSpacing, ySpacing }`. |
| `showToolbar` | `true` | All | Focused-chart toolbar. |
| `showLatestValueLine` | `true` | Line, Area, Scatter | Latest value connector and label. |
| `latestValueLabelMaxDigits` | `null` | Line, Area, Scatter | Maximum numeric digits in Y-axis tick and latest-value labels. |
| `highlightSeriesOnLatestValueHover` | `true` | Line, Area, Scatter | Hover a latest-value label to fade other series and show its name. |
| `highlightedSeriesIdsByChart` | `{}` | Line, Area, Scatter | Controlled series IDs to highlight per chart while fading others. |
| `showTooltips` | `true` | All | Crosshair and nearest-value tooltip. |
| `xAxisLabel` | `STEP` | All | Default tooltip label for the category/X value. |
| `followLatest` | `false` | All | Always follow appended values. |
| `followVisibleLatest` | `true` | All | Follow appends when the latest point was visible. |
| `drawings` | `[]` | Line, Area, Scatter | Initial or replacement drawing state. |
| `movingAverageByChart` | `{}` | Line, Area, Scatter | Moving-average state keyed by chart id. |
| `topMarkers` | `[]` | Line, Area, Scatter | Clickable markers positioned by `x` or `step`. |
| `disableDrawings` | `false` | Line, Area, Scatter | Disable drawing and moving-average controls. |

### Drawings and callbacks

Drawing, selection, active-tool, moving-average, marker, clearing, and context-menu callbacks work in both entry points. The controller updates its own state before emitting change callbacks; passing an explicit replacement through `setOptions()` or React props synchronizes external state back into it.

Supported drawing tools are `trendline`, `hline`, `vline`, and `pin`. Context-menu payloads contain `{ chart, event, point }`, where `event` is a native `MouseEvent` and `point` is the data coordinate when the click is inside the plot.

## Examples

The example files are development examples in the repository and are not included in the installed npm package. From a cloned repository, run:

```bash
npm install
npm run build
npm run examples
```

Then open:

- Vanilla Web: <http://127.0.0.1:4178/examples/vanilla.html>
- Standalone script: <http://127.0.0.1:4178/examples/standalone.html>
- React: <http://127.0.0.1:4178/examples/react.html>
- Bar charts: <http://127.0.0.1:4178/examples/bars.html>

## License

[MIT](./LICENSE) © FarangLab.

Bundled Phosphor SVG paths are covered by the notice in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
