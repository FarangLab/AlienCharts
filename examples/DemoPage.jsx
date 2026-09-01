import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChartGrid,
  createAreaSeries,
  createScatterSeries,
} from "../src/react/index.js";
import { createMockCharts } from "../src/core/mockData.js";

const getCurrentTheme = () =>
  typeof document !== "undefined" &&
  document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";

const fractionalPart = (value) => value - Math.floor(value);

const getScatterValue = (index, baseline, seed) => {
  const noiseA = fractionalPart(
    Math.sin((index + 1) * 12.9898 + seed * 0.731) * 43758.5453,
  );
  const noiseB = fractionalPart(
    Math.sin((index + 1) * 78.233 + seed * 1.137) * 24634.6345,
  );
  const trend = Math.log1p(index) * 4.2;
  const outlier = noiseB > 0.94 ? (noiseB - 0.94) * 100 : 0;
  return baseline - 10 + trend + (noiseA - 0.5) * 15 + outlier;
};

const sampleScatterX = (series, maximumPoints = 180) => {
  const pointCount = Math.min(maximumPoints, series.length);
  if (!pointCount) return new Float64Array(0);
  if (pointCount === 1) return new Float64Array([series.rawX[0]]);
  return Float64Array.from({ length: pointCount }, (_, index) => {
    const sourceIndex = Math.round(
      (index / (pointCount - 1)) * (series.length - 1),
    );
    return series.rawX[sourceIndex];
  });
};

const appendPoints = (charts, pointsPerSeries) => {
  charts.forEach((chart) => {
    chart.series.forEach((series, seriesIndex) => {
      const length = series.length;
      const x = new Float64Array(pointsPerSeries);
      const y = new Float32Array(pointsPerSeries);
      let value = series.rawY[length - 1] ?? 0;
      const lastX = series.rawX[length - 1] ?? 0;
      for (let i = 0; i < pointsPerSeries; i += 1) {
        const nextIndex = length + i;
        x[i] = lastX + i + 1;
        if (series.type === "scatter") {
          y[i] = getScatterValue(
            nextIndex,
            series.__demoScatterBaseline ?? value,
            series.__demoScatterSeed ?? seriesIndex,
          );
        } else {
          value +=
            Math.sin(nextIndex * 0.004 + seriesIndex) * 0.04 +
            Math.cos(nextIndex * 0.021) * 0.015;
          y[i] = value;
        }
      }
      series.append(x, y);
    });
  });
};

const createDemoCharts = (options, chartType) => {
  const charts = createMockCharts(options);
  if (chartType === "line") return charts;
  return charts.map((chart, chartIndex) => {
    const resolvedType = chartType === "mixed"
      ? ["line", "area", "scatter"][chartIndex % 3]
      : chartType;
    if (resolvedType === "line") return chart;
    return {
      ...chart,
      series: chart.series.map((series, seriesIndex) =>
        resolvedType === "area"
          ? createAreaSeries({
              id: series.id,
              name: series.name,
              color: series.color,
              tags: series.tags,
              maxLevels: series.maxLevels,
              fillOpacity: Math.max(0.12, 0.3 - seriesIndex * 0.04),
              x: series.rawX.subarray(0, series.length),
              y: series.rawY.subarray(0, series.length),
            })
          : (() => {
              const baseline = series.rawY[0] ?? 0;
              const seed = chartIndex * 101 + seriesIndex * 17;
              const scatterX = sampleScatterX(series);
              const scatter = createScatterSeries({
                id: series.id,
                name: series.name,
                color: series.color,
                tags: series.tags,
                maxLevels: series.maxLevels,
                pointOpacity: Math.max(0.8, 0.95 - seriesIndex * 0.05),
                pointSize: Math.max(7, 10 - seriesIndex),
                pointStrokeColor: "#111827",
                pointStrokeWidth: 1.4,
                x: scatterX,
                y: Float32Array.from(
                  { length: scatterX.length },
                  (_, index) => getScatterValue(index, baseline, seed),
                ),
              });
              scatter.__demoScatterBaseline = baseline;
              scatter.__demoScatterSeed = seed;
              return scatter;
            })()),
    };
  });
};

function DemoPage({
  Button,
  Input,
  Switch,
  initialChartCount = 50,
  initialPointCount = 100000,
  initialSeriesPerChart = 2,
  initialColumns = 3,
  initialChartType = "mixed",
  initialLiveAppend = false,
  showDatasetControls = true,
}) {
  const [chartCount, setChartCount] = useState(initialChartCount);
  const [pointCount, setPointCount] = useState(initialPointCount);
  const [seriesPerChart, setSeriesPerChart] = useState(initialSeriesPerChart);
  const [columns, setColumns] = useState(initialColumns);
  const [chartType, setChartType] = useState(initialChartType);
  const [liveAppend, setLiveAppend] = useState(initialLiveAppend);
  const [gridLines, setGridLines] = useState(false);
  const [antialiasLines, setAntialiasLines] = useState(false);
  const [showTooltips, setShowTooltips] = useState(true);
  const [showLatestValueLine, setShowLatestValueLine] = useState(true);
  const [mockRevision, setMockRevision] = useState(0);
  const [dataRevision, setDataRevision] = useState(0);
  const [appendedPoints, setAppendedPoints] = useState(0);
  const [theme, setTheme] = useState(getCurrentTheme);
  const [drawings, setDrawings] = useState([]);
  const [activeDrawingTool, setActiveDrawingTool] = useState(null);
  const [selectedDrawingId, setSelectedDrawingId] = useState(null);
  const [movingAverageByChart, setMovingAverageByChart] = useState({});
  const [charts, setCharts] = useState(() => {
    const generated = createDemoCharts({
      chartCount: initialChartCount,
      pointCount: initialPointCount,
      seriesPerChart: initialSeriesPerChart,
    }, initialChartType);
    return generated;
  });
  const chartsRef = useRef(charts);
  const chartGridRef = useRef(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const observer = new MutationObserver(() => {
      setTheme(getCurrentTheme());
    });
    observer.observe(document.documentElement, {
      attributeFilter: ["class"],
      attributes: true,
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const generation = mockRevision;
    void generation;
    const generated = createDemoCharts({
      chartCount,
      pointCount,
      seriesPerChart,
    }, chartType);
    chartsRef.current = generated;
    setCharts(generated);
    setAppendedPoints(0);
    setDataRevision((value) => value + 1);
  }, [chartCount, chartType, pointCount, seriesPerChart, mockRevision]);

  useEffect(() => {
    chartsRef.current = charts;
  }, [charts]);

  useEffect(() => {
    if (!liveAppend) return undefined;
    const interval = setInterval(() => {
      if (!chartsRef.current) return;
      appendPoints(chartsRef.current, 250);
      setAppendedPoints((value) => value + 250);
      setDataRevision((value) => value + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [liveAppend]);

  const regenerate = () => {
    setMockRevision((value) => value + 1);
    setDataRevision((value) => value + 1);
    setAppendedPoints(0);
  };

  const appendBatch = (pointsPerSeries = 5000) => {
    if (!chartsRef.current) return;
    appendPoints(chartsRef.current, pointsPerSeries);
    setAppendedPoints((value) => value + pointsPerSeries);
    setDataRevision((value) => value + 1);
  };

  const jumpLatest = () => {
    chartGridRef.current?.jumpToLatest();
  };

  const createDrawingId = useCallback(
    () => `demo-drawing-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    [],
  );

  const updateMovingAverageForChart = useCallback((chartId, updater) => {
    setMovingAverageByChart((previous) => {
      const safePrevious = previous && typeof previous === "object" ? previous : {};
      const current =
        safePrevious[chartId] && typeof safePrevious[chartId] === "object"
          ? safePrevious[chartId]
          : {};
      const next = typeof updater === "function" ? updater(current) : updater;
      return {
        ...safePrevious,
        [chartId]: next,
      };
    });
  }, []);

  const handleMovingAverageToggle = useCallback(
    (chartId) => {
      updateMovingAverageForChart(chartId, (current) => {
        const enabled = !current?.enabled;
        return {
          ...current,
          enabled,
          period: Number.isFinite(Number(current?.period))
            ? Math.max(1, Math.round(Number(current.period)))
            : 21,
          type: current?.type === "sma" ? "sma" : "ema",
        };
      });
    },
    [updateMovingAverageForChart],
  );

  const handleMovingAverageChange = useCallback(
    (chartId, nextMovingAverage) => {
      updateMovingAverageForChart(chartId, {
        ...nextMovingAverage,
        enabled: true,
        period: Number.isFinite(Number(nextMovingAverage?.period))
          ? Math.max(1, Math.round(Number(nextMovingAverage.period)))
          : 21,
        type: nextMovingAverage?.type === "sma" ? "sma" : "ema",
      });
    },
    [updateMovingAverageForChart],
  );

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-background"
      data-demo-chart-type={chartType}
      data-demo-page
    >
      <div
        className="flex flex-wrap items-center gap-3 border-b border-border/70 px-3 py-2 text-sm"
        data-demo-toolbar
      >
        <div className="font-semibold">AlienCharts Demo</div>
        {showDatasetControls ? (
          <>
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Charts
              <Input
                className="h-7 w-20"
                min={1}
                max={100}
                type="number"
                value={chartCount}
                onChange={(event) =>
                  setChartCount(Math.max(1, Number(event.target.value) || 1))
                }
              />
            </label>
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Points
              <Input
                className="h-7 w-28"
                min={1000}
                step={50000}
                type="number"
                value={pointCount}
                onChange={(event) =>
                  setPointCount(
                    Math.max(1000, Number(event.target.value) || 1000),
                  )
                }
              />
            </label>
            <label className="flex items-center gap-1.5 text-muted-foreground">
              Series
              <Input
                className="h-7 w-16"
                min={1}
                max={6}
                type="number"
                value={seriesPerChart}
                onChange={(event) =>
                  setSeriesPerChart(
                    Math.max(1, Number(event.target.value) || 1),
                  )
                }
              />
            </label>
          </>
        ) : null}
        <label className="flex items-center gap-1.5 text-muted-foreground">
          Chart type
          <select
            aria-label="Chart type"
            className="h-7 rounded-sm border border-border/60 bg-background px-2 text-foreground"
            value={chartType}
            onChange={(event) => setChartType(event.target.value)}
          >
            <option value="mixed">Line + area + scatter grid</option>
            <option value="line">Line</option>
            <option value="area">Area</option>
            <option value="scatter">Scatter</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-muted-foreground">
          Columns
          <Input
            className="h-7 w-16"
            min={1}
            max={6}
            type="number"
            value={columns}
            onChange={(event) =>
              setColumns(Math.max(1, Number(event.target.value) || 1))
            }
          />
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            aria-label="Toggle live append"
            checked={liveAppend}
            onCheckedChange={setLiveAppend}
          />
          Live append
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            aria-label="Toggle grid lines"
            checked={gridLines}
            onCheckedChange={setGridLines}
          />
          Grid lines
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            aria-label="Toggle antialiasing"
            checked={antialiasLines}
            onCheckedChange={setAntialiasLines}
          />
          Antialiasing
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            aria-label="Toggle tooltips"
            checked={showTooltips}
            onCheckedChange={setShowTooltips}
          />
          Tooltips
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          <Switch
            aria-label="Toggle latest-value line"
            checked={showLatestValueLine}
            onCheckedChange={setShowLatestValueLine}
          />
          Latest-value line
        </label>
        <Button size="sm" variant="outline" onClick={regenerate}>
          Regenerate
        </Button>
        <Button size="sm" variant="outline" onClick={() => appendBatch()}>
          Append 5K
        </Button>
        <Button size="sm" variant="outline" onClick={jumpLatest}>
          Jump latest
        </Button>
        <div
          className="ml-auto text-xs text-muted-foreground"
          data-demo-status
        >
          {chartCount} charts / {seriesPerChart} series / {chartType} /{" "}
          {(pointCount + appendedPoints).toLocaleString()} points
          {appendedPoints > 0
            ? ` / +${appendedPoints.toLocaleString()} live`
            : ""}
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <ChartGrid
          ref={chartGridRef}
          activeDrawingTool={activeDrawingTool}
          antialiasLines={antialiasLines}
          backgroundColor={theme === "dark" ? "#101935" : "#f5f9ff"}
          charts={charts}
          columns={columns}
          dataRevision={dataRevision}
          drawings={drawings}
          gridLines={gridLines}
          initialVisiblePoints={250000}
          movingAverageByChart={movingAverageByChart}
          selectedDrawingId={selectedDrawingId}
          showLatestValueLine={showLatestValueLine}
          showTooltips={showTooltips}
          createDrawingId={createDrawingId}
          onActiveDrawingToolChange={setActiveDrawingTool}
          onDrawingsChange={setDrawings}
          onMovingAverageChange={handleMovingAverageChange}
          onMovingAverageToggle={handleMovingAverageToggle}
          onSelectedDrawingIdChange={setSelectedDrawingId}
        />
      </div>
    </div>
  );
}

export default DemoPage;
