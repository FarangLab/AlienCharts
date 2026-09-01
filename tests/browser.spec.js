import { expect, test } from "@playwright/test";

test("standalone global build renders, updates, and cleans up", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/standalone.html");

  const exports = await page.evaluate(() => [
    "AreaSeries",
    "BarSeries",
    "LineSeries",
    "ScatterSeries",
    "createAreaSeries",
    "createBarSeries",
    "createChartGrid",
    "createLineSeries",
    "createMockCharts",
    "createScatterSeries",
    "createSeries",
  ].filter((name) => typeof window.AlienCharts?.[name] !== "function"));
  expect(exports).toEqual([]);
  await expect(page.locator("[data-chart-index]")).toHaveCount(4);
  await expect.poll(() => page.evaluate(() =>
    getComputedStyle(
      document.querySelector("[data-chart-index]").parentElement,
    ).gridTemplateColumns.split(" ").length,
  )).toBe(2);
  await expect(page.locator("canvas")).toHaveAttribute("width", /[1-9]/);

  await page.evaluate(() => window.alienchartsStandaloneExample.append());
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsStandaloneExample.series.length,
  )).toBe(101);

  await page.evaluate(() =>
    window.alienchartsStandaloneExample.controller.destroy(),
  );
  await expect(page.locator("#app > *")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("GitHub Pages demo renders and appends live data", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/demo/index.html");

  await expect(page.locator("[data-chart-index]")).toHaveCount(50);
  await expect(
    page.locator("[data-demo-toolbar]").getByRole("spinbutton"),
  ).toHaveCount(1);
  const chartType = page.getByRole("combobox", { name: "Chart type" });
  await expect(chartType).toHaveValue("mixed");
  await expect(page.locator("[data-demo-page]")).toHaveAttribute(
    "data-demo-chart-type",
    "mixed",
  );
  await expect(page.getByRole("link", { name: "View on GitHub" })).toBeVisible();
  await expect.poll(() =>
    page.locator("[data-demo-status]").innerText(),
  ).toContain("+250 live");

  const gridLines = page.getByRole("switch", { name: "Toggle grid lines" });
  const antialiasing = page.getByRole("switch", { name: "Toggle antialiasing" });
  const tooltips = page.getByRole("switch", { name: "Toggle tooltips" });
  const latestValueLine = page.getByRole("switch", {
    name: "Toggle latest-value line",
  });
  await expect(gridLines).not.toBeChecked();
  await expect(antialiasing).not.toBeChecked();
  await expect(tooltips).toBeChecked();
  await expect(latestValueLine).toBeChecked();

  await gridLines.click();
  await antialiasing.click();
  await expect(gridLines).toBeChecked();
  await expect(antialiasing).toBeChecked();
  await expect(page.locator("[data-grid-lines]").first()).toBeVisible();

  await tooltips.click();
  await page.locator("[data-chart-index]").first().hover({
    position: { x: 150, y: 120 },
  });
  await expect(page.locator("[data-crosshair-tooltip]")).toHaveCount(0);

  await latestValueLine.click();
  await expect(page.locator("[data-latest-lines] > *")).toHaveCount(0);

  await chartType.selectOption("scatter");
  await expect(page.locator("[data-demo-page]")).toHaveAttribute(
    "data-demo-chart-type",
    "scatter",
  );
  await expect(page.locator("[data-chart-index]")).toHaveCount(50);
  const scatterGpuError = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)));
    const gl = document.querySelector("canvas").getContext("webgl2");
    gl.finish();
    return gl.getError();
  });
  expect(scatterGpuError).toBe(0);

  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  await page.locator("[data-chart-index]").first().click({
    position: { x: 150, y: 120 },
  });
  await page.getByRole("button", { name: "Maximize chart" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    Boolean(
      document.elementFromPoint(20, 20)
        ?.closest("[data-aliencharts-fullscreen]"),
    ),
  )).toBeTruthy();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  expect(errors).toEqual([]);
});

test("vanilla renders, updates, interacts, and cleans up", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/vanilla.html");
  await expect(page.locator("[data-chart-index]")).toHaveCount(2);
  await expect(page.locator("canvas")).toHaveAttribute("width", /[1-9]/);
  await page.evaluate(() => {
    const firstCell = document.querySelector("[data-chart-index]");
    firstCell.dataset.persistenceMarker = "preserved";
    const { controller } = window.alienchartsExample;
    controller.setCharts(
      controller.options.charts.map((chart) => ({
        ...chart,
        series: [...chart.series],
      })),
    );
  });
  await expect(page.locator("[data-chart-index]").first()).toHaveAttribute(
    "data-persistence-marker",
    "preserved",
  );
  await page.getByRole("button", { name: "Checkpoint" }).first().click();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.events.some(([name]) => name === "marker"))).toBeTruthy();

  await page.locator("[data-chart-index]").first().click({ position: { x: 150, y: 120 } });
  await expect(page.getByRole("button", { name: "Maximize chart" })).toBeVisible();
  const initialLineView = await page.evaluate(() => {
    const { controller } = window.alienchartsExample;
    const state = controller.viewStates.get("loss");
    return {
      scale: controller.yScales.get("loss"),
      span: state.xMax - state.xMin,
    };
  });
  await page.locator("[data-chart-index]").first().hover({
    position: { x: 300, y: 160 },
  });
  const crosshairProjectionError = () => page.evaluate(() => {
    const { controller } = window.alienchartsExample;
    const crosshair = controller.crosshair;
    const layout = controller.layouts.find(
      (candidate) => candidate.chart.id === crosshair?.chartId,
    );
    if (!crosshair || !layout) return Number.POSITIVE_INFINITY;
    const state = controller.viewStates.get(layout.chart.id);
    const range = controller.getRange(layout, state);
    const transform = controller.getTransform(layout, state, range);
    return Math.max(
      ...crosshair.points.map((point) => {
        const projected = transform.dataToScreen({
          x: point.xValue,
          y: point.yValue,
        });
        return Math.hypot(projected.x - point.x, projected.y - point.y);
      }),
    );
  });
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, -400);
  await page.keyboard.up("Shift");
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsExample.controller.yScales.get("loss"),
  )).toBeLessThan(initialLineView.scale);
  await expect.poll(crosshairProjectionError).toBeLessThan(0.01);
  const lineViewAfterVerticalZoom = await page.evaluate(() => {
    const state = window.alienchartsExample.controller.viewStates.get("loss");
    return state.xMax - state.xMin;
  });
  expect(lineViewAfterVerticalZoom).toBeCloseTo(initialLineView.span, 5);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => {
    const state = window.alienchartsExample.controller.viewStates.get("loss");
    return state.xMax - state.xMin;
  })).toBeLessThan(lineViewAfterVerticalZoom);
  await expect.poll(crosshairProjectionError).toBeLessThan(0.01);
  await page.evaluate(() =>
    window.alienchartsExample.controller.resetChart("loss"),
  );
  await page.getByRole("button", { name: "Toggle moving average" }).click();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.events.some(([name]) => name === "moving-average"))).toBeTruthy();
  await page.locator("[data-moving-period]").fill("34");
  await expect(page.locator("[data-moving-period]")).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.controller.movingAverageByChart.loss.period)).toBe(34);
  await page.getByRole("button", { name: "Draw trendline" }).click();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.controller.activeDrawingTool)).toBe("trendline");
  const cellBox = await page.locator("[data-chart-index]").first().boundingBox();
  await page.mouse.click(cellBox.x + 200, cellBox.y + 100);
  await expect.poll(() => page.evaluate(() => Boolean(window.alienchartsExample.controller.drawingSession))).toBeTruthy();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.controller.drawings.length)).toBe(0);
  await page.mouse.move(cellBox.x + 100, cellBox.y + 180);
  await expect(page.locator("[data-drawing-line]")).toHaveCount(1);
  await page.mouse.click(cellBox.x + 100, cellBox.y + 180);
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.events.some(([name]) => name === "drawings"))).toBeTruthy();
  const extendedTrendline = await page.locator("[data-drawing-line]").evaluate((line) => ({
    x1: Number(line.getAttribute("x1")),
    x2: Number(line.getAttribute("x2")),
    startX: Number(document.querySelector('[data-drawing-anchor="start"]').getAttribute("cx")),
    endX: Number(document.querySelector('[data-drawing-anchor="end"]').getAttribute("cx")),
  }));
  expect(Math.min(extendedTrendline.x1, extendedTrendline.x2)).toBeLessThanOrEqual(extendedTrendline.endX);
  expect(Math.max(extendedTrendline.x1, extendedTrendline.x2)).toBeGreaterThanOrEqual(extendedTrendline.startX);
  const drawingOptionsBox = await page.locator("[data-drawing-options]").boundingBox();
  expect(drawingOptionsBox.x + drawingOptionsBox.width).toBeLessThanOrEqual(cellBox.x + cellBox.width + 1);
  await page.locator("[data-drawing-color]").fill("#ef4444");
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.controller.drawings[0].style.color)).toBe("#ef4444");
  await page.getByRole("button", { name: "Place pin" }).click();
  await page.locator("[data-chart-index]").first().click({ position: { x: 300, y: 160 } });
  await page.locator("[data-pin-text]").fill("release marker");
  await expect(page.locator("[data-pin-text]")).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.controller.drawings.at(-1).style.text)).toBe("release marker");
  await page.locator("[data-chart-index]").first().dispatchEvent("contextmenu", { clientX: 250, clientY: 140, button: 2 });
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.events.some(([name]) => name === "context-menu"))).toBeTruthy();
  await page.locator("[data-chart-index]").first().hover({ position: { x: 260, y: 150 } });
  await expect(page.getByText(/STEP:/)).toBeVisible();
  await expect.poll(() => page.locator("[data-crosshair-tooltip]").evaluate((node) => getComputedStyle(node).backdropFilter)).not.toBe("none");
  await page.mouse.move(cellBox.x + 380, cellBox.y + 240);
  await page.mouse.down();
  await page.mouse.move(cellBox.x + 480, cellBox.y + 260);
  await expect.poll(() => page.evaluate(() => ({
    crosshairX: window.alienchartsExample.controller.crosshair.x,
    pointX: window.alienchartsExample.controller.crosshair.points[0].x,
  }))).toMatchObject({ crosshairX: cellBox.x + 480 });
  const dragCrosshair = await page.evaluate(() => window.alienchartsExample.controller.crosshair);
  expect(Math.abs(dragCrosshair.points[0].x - dragCrosshair.x)).toBeLessThan(5);
  await page.mouse.up();
  await page.evaluate(() => window.alienchartsExample.setColumns(1));
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector("[data-chart-index]").parentElement).gridTemplateColumns.split(" ").length)).toBe(1);

  await page.evaluate(() => window.alienchartsExample.append());
  await expect.poll(() => page.evaluate(() => window.alienchartsExample.charts[0].series[0].length)).toBe(202);
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Maximize chart" }).first().dispatchEvent("click");
  await expect(page.locator("[data-aliencharts-fullscreen]")).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toHaveCount(0);

  await page.evaluate(() => window.alienchartsExample.controller.destroy());
  await expect(page.locator("#app > *")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("large grids keep the WebGL surface viewport-sized", async ({ page }) => {
  await page.goto("/examples/vanilla.html");
  await page.evaluate(async () => {
    const { createLineSeries } = await import("/src/vanilla/index.js");
    const charts = Array.from({ length: 271 }, (_, chartIndex) => ({
      id: `large-grid-chart-${chartIndex}`,
      title: `Large grid chart ${chartIndex}`,
      series: Array.from({ length: 2 }, (_, seriesIndex) =>
        createLineSeries({
          id: `large-grid-series-${chartIndex}-${seriesIndex}`,
          name: `Series ${seriesIndex}`,
          color: seriesIndex ? "#22c55e" : "#38bdf8",
          x: [0, 1, 2, 3],
          y: [seriesIndex, seriesIndex + 1, seriesIndex, seriesIndex + 2],
        })),
    }));
    window.alienchartsExample.controller.setOptions({
      charts,
      columns: 3,
    });
  });

  await expect(page.locator("[data-chart-index]")).toHaveCount(271);
  const initial = await page.locator("canvas").evaluate((canvas) => {
    const host = canvas.parentElement;
    return {
      canvasHeight: canvas.height,
      dpr: Math.min(2, window.devicePixelRatio || 1),
      hostClientHeight: host.clientHeight,
      hostScrollHeight: host.scrollHeight,
    };
  });
  expect(initial.hostScrollHeight).toBeGreaterThan(32768);
  expect(initial.canvasHeight).toBeLessThanOrEqual(
    Math.floor(initial.hostClientHeight * initial.dpr),
  );
  const renderedImageSize = async () =>
    (await page.locator("canvas").screenshot()).byteLength;
  await expect.poll(renderedImageSize).toBeGreaterThan(5000);

  await page.evaluate(() => {
    const { controller } = window.alienchartsExample;
    controller.container.scrollTop = controller.container.scrollHeight;
  });
  await expect.poll(() => page.locator("canvas").evaluate((canvas) =>
    canvas.style.transform,
  )).not.toBe("translate(0px, 0px)");
  await expect(page.locator("[data-chart-index]").last()).toBeVisible();
  await expect.poll(renderedImageSize).toBeGreaterThan(5000);
});

test("solid, dashed, and dotted line series render together", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/vanilla.html");
  await page.evaluate(async () => {
    const { createLineSeries } = await import("/src/vanilla/index.js");
    const styles = ["solid", "dashed", "dotted"];
    const colors = ["#38bdf8", "#64748b", "#f97316"];
    const series = styles.map((lineStyle, index) =>
      createLineSeries({
        id: `style-${lineStyle}`,
        name: lineStyle,
        color: colors[index],
        tags:
          index === 0
            ? [{ label: "★ Top performer", tone: "success" }]
            : [],
        lineStyle,
        x: [0, 1, 2, 3, 4],
        y: [index, index + 1, index + 0.5, index + 1.5, index + 1],
      }),
    );
    window.alienchartsExample.controller.setOptions({
      charts: [{ id: "line-styles", title: "Line styles", series }],
      antialiasLines: true,
      columns: 1,
    });
  });

  await expect(page.locator("[data-chart-index]")).toHaveCount(1);
  await expect.poll(() =>
    page.locator("canvas").screenshot().then((image) => image.byteLength),
  ).toBeGreaterThan(5000);
  const styles = await page.evaluate(() =>
    window.alienchartsExample.controller.options.charts[0].series.map(
      (series) => series.lineStyle,
    ),
  );
  expect(styles).toEqual(["solid", "dashed", "dotted"]);
  await page.locator("[data-chart-index]").hover({
    position: { x: 220, y: 140 },
  });
  await expect(page.getByText("★ Top performer")).toBeVisible();
  expect(errors).toEqual([]);
});

test("latest-value labels limit digits and highlight their series", async ({
  page,
}) => {
  await page.goto("/examples/vanilla.html");
  await page.evaluate(async () => {
    const { createLineSeries } = await import("/src/vanilla/index.js");
    const series = [
      createLineSeries({
        id: "precise-small",
        name: "Precise small run",
        color: "#38bdf8",
        tags: [{ label: "Top performer", tone: "success" }, "Focused"],
        x: [0, 1, 2],
        y: [0.02, 0.015, 0.01234],
      }),
      createLineSeries({
        id: "precise-large",
        name: "Precise large run",
        color: "#f97316",
        lineStyle: "dotted",
        x: [0, 1, 2],
        y: [99, 100, 100.2],
      }),
    ];
    window.alienchartsExample.controller.setOptions({
      charts: [{ id: "latest-values", title: "Latest values", series }],
      columns: 1,
      latestValueLabelMaxDigits: 3,
    });
  });

  const labels = page.locator("[data-latest-value-label]");
  await expect(labels).toHaveCount(2);
  await expect(labels.filter({ hasText: "0.01" })).toHaveCount(1);
  await expect(labels.filter({ hasText: "100" })).toHaveCount(1);
  const tickLabels = page.locator("[data-y-axis-tick]");
  await expect(tickLabels).toHaveCount(5);
  await expect.poll(async () => {
    const values = await tickLabels.allTextContents();
    return values.every(
      (value) => (value.match(/\d/g) || []).length <= 3,
    );
  }).toBe(true);

  await labels.filter({ hasText: "0.01" }).hover();
  await expect(page.locator("[data-latest-value-tooltip]")).toHaveText(
    /Precise small run/,
  );
  await expect(
    page.locator("[data-latest-value-tooltip] [data-series-tag]"),
  ).toHaveText(["Top performer", "Focused"]);
  await expect.poll(async () => {
    const plotBox = await page.locator("[data-grid-lines]").boundingBox();
    const chartBox = await page.locator("[data-chart-index]").boundingBox();
    const tooltipBox = await page
      .locator("[data-latest-value-tooltip]")
      .boundingBox();
    return {
      rightOffset: Math.round(
        plotBox.x + plotBox.width - (tooltipBox.x + tooltipBox.width),
      ),
      topOffset: Math.round(tooltipBox.y - chartBox.y),
    };
  }).toEqual({ rightOffset: 8, topOffset: 8 });
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsExample.controller.hoveredLatestValue?.seriesId,
  )).toBe("precise-small");

  await page.locator("[data-chart-index]").hover({
    position: { x: 180, y: 140 },
  });
  await expect(page.locator("[data-latest-value-tooltip]")).toHaveCount(0);

  await page.evaluate(() => {
    window.alienchartsExample.controller.setOptions({
      highlightSeriesOnLatestValueHover: false,
    });
  });
  await expect(labels.first()).toHaveClass(/pointer-events-none/);
  await page.locator("[data-y-axis]").hover({ force: true });
  await expect(page.locator("[data-latest-value-tooltip]")).toHaveCount(0);
});

test("zoomed drawings are clipped to their owning chart plot", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/vanilla.html");
  const cells = page.locator("[data-chart-index]");
  const firstCell = await cells.first().boundingBox();
  const secondCell = await cells.nth(1).boundingBox();

  await page.evaluate(() => {
    const { controller } = window.alienchartsExample;
    controller.setOptions({
      drawings: [{
        id: "offscreen-vline",
        chartId: "loss",
        type: "vline",
        start: { x: 30, y: 0 },
        end: { x: 30, y: 0 },
      }],
    });
    controller.viewStates.set("loss", { xMin: 0, xMax: 20 });
    controller.requestRender();
  });

  const line = page.locator('[data-drawing-chart="loss"] [data-drawing-line]');
  await expect(line).toHaveCount(1);
  const projectedX = Number(await line.getAttribute("x1"));
  expect(projectedX).toBeGreaterThan(secondCell.x);
  expect(projectedX).toBeLessThan(secondCell.x + secondCell.width);

  const drawingGroup = page.locator('[data-drawing-chart="loss"]');
  await expect(drawingGroup).toHaveAttribute(
    "clip-path",
    /drawing-clip-grid/,
  );
  const clipRect = page.locator('[data-drawing-clip="loss"]');
  const clip = await clipRect.evaluate((node) => ({
    x: Number(node.getAttribute("x")),
    width: Number(node.getAttribute("width")),
  }));
  expect(clip.x).toBeGreaterThanOrEqual(firstCell.x);
  expect(clip.x + clip.width).toBeLessThanOrEqual(
    firstCell.x + firstCell.width,
  );
  expect(errors).toEqual([]);
});

test("crosshair points are clipped to their owning chart plot", async ({
  page,
}) => {
  await page.goto("/examples/vanilla.html");
  await expect(page.locator("canvas")).toHaveAttribute("width", /[1-9]/);

  await page.evaluate(() => {
    const { controller } = window.alienchartsExample;
    const layout = controller.layouts[0];
    const plot = { ...layout.plot };
    controller.crosshair = {
      chartId: layout.chart.id,
      x: plot.x + plot.width / 2,
      y: plot.y + plot.height / 2,
      xValue: 100,
      categoryLabel: "100",
      points: [{
        id: "offscreen-series",
        name: "Offscreen series",
        color: "#38bdf8",
        x: plot.x + plot.width / 2,
        y: plot.y + plot.height + 40,
        xValue: 100,
        yValue: -100,
      }],
      plot,
      tooltipX: plot.x + 12,
      tooltipY: plot.y + 12,
    };
    controller.renderOverlays();
  });

  const layer = page.locator("[data-crosshair-points]");
  await expect(layer).toHaveCSS("overflow", "hidden");
  const geometry = await page.locator("[data-crosshair-point]").first()
    .evaluate((point) => {
      return {
        pointY: Number.parseFloat(point.style.top),
        layerHeight: Number.parseFloat(point.parentElement.style.height),
      };
    });
  expect(geometry.pointY).toBeGreaterThan(geometry.layerHeight);
  const intersection = await page.locator("[data-crosshair-point]").first()
    .evaluate((point) => new Promise((resolve) => {
      const observer = new IntersectionObserver(([entry]) => {
        observer.disconnect();
        resolve({
          ratio: entry.intersectionRatio,
          width: entry.intersectionRect.width,
          height: entry.intersectionRect.height,
        });
      });
      observer.observe(point);
    }));
  expect(intersection).toEqual({ ratio: 0, width: 0, height: 0 });
});

test("free Y panning unlocks after manual scaling and keeps its range stable", async ({
  page,
}) => {
  await page.goto("/examples/vanilla.html");
  const cell = page.locator("[data-chart-index]").first();
  const box = await cell.boundingBox();
  const center = { x: box.x + 260, y: box.y + 150 };

  const initialState = await page.evaluate(() => ({
    view: {
      ...window.alienchartsExample.controller.viewStates.get("loss"),
    },
    offset: window.alienchartsExample.controller.yOffsets.get("loss"),
  }));
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 80, center.y + 40);
  await page.mouse.up();
  const lockedPan = await page.evaluate(() => ({
    view: {
      ...window.alienchartsExample.controller.viewStates.get("loss"),
    },
    offset: window.alienchartsExample.controller.yOffsets.get("loss"),
    manual: window.alienchartsExample.controller.yBaseRanges.has("loss"),
  }));
  expect(lockedPan.view.xMin).not.toBeCloseTo(initialState.view.xMin, 5);
  expect(lockedPan.offset).toBe(initialState.offset);
  expect(lockedPan.manual).toBe(false);

  await page.evaluate(() =>
    window.alienchartsExample.controller.resetChart("loss"));
  await page.mouse.move(center.x, center.y);
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, -400);
  await page.keyboard.up("Shift");
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsExample.controller.yBaseRanges.has("loss"),
  )).toBe(true);

  const beforeHorizontalPan = await page.evaluate(() => {
    const controller = window.alienchartsExample.controller;
    const range = controller.getRange(controller.layouts[0]);
    return {
      minY: range.minY,
      maxY: range.maxY,
      offset: controller.yOffsets.get("loss"),
      xMin: controller.viewStates.get("loss").xMin,
    };
  });
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 80, center.y);
  await page.mouse.up();
  const afterHorizontalPan = await page.evaluate(() => {
    const controller = window.alienchartsExample.controller;
    const range = controller.getRange(controller.layouts[0]);
    return {
      minY: range.minY,
      maxY: range.maxY,
      offset: controller.yOffsets.get("loss"),
      xMin: controller.viewStates.get("loss").xMin,
    };
  });
  expect(afterHorizontalPan.xMin).not.toBeCloseTo(
    beforeHorizontalPan.xMin,
    5,
  );
  expect(afterHorizontalPan.offset).toBe(beforeHorizontalPan.offset);
  expect(afterHorizontalPan.minY).toBeCloseTo(beforeHorizontalPan.minY, 10);
  expect(afterHorizontalPan.maxY).toBeCloseTo(beforeHorizontalPan.maxY, 10);

  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x, center.y + 40);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsExample.controller.yOffsets.get("loss"),
  )).not.toBe(beforeHorizontalPan.offset);

  await page.evaluate(() =>
    window.alienchartsExample.controller.resetChart("loss"));
  expect(await page.evaluate(() => ({
    manual: window.alienchartsExample.controller.yBaseRanges.has("loss"),
    offset: window.alienchartsExample.controller.yOffsets.get("loss"),
  }))).toEqual({ manual: false, offset: 0 });

  await page.mouse.move(box.x + box.width - 20, center.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 20, center.y - 40);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsExample.controller.yBaseRanges.has("loss"),
  )).toBe(true);
});

test("React adapter survives Strict Mode and synchronizes updates", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/react.html");
  await expect(page.locator("[data-chart-index]")).toHaveCount(4);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector("[data-chart-index]").parentElement).gridTemplateColumns.split(" ").length)).toBe(2);
  await page.evaluate(() => window.reactAlienchartsExample.append());
  await page.evaluate(() => window.reactAlienchartsExample.setColumns(1));
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector("[data-chart-index]").parentElement).gridTemplateColumns.split(" ").length)).toBe(1);
  await expect(page.locator("[data-chart-index]")).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("GPU bar charts render and interact in both orientations", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/bars.html");
  const cells = page.locator("[data-chart-index]");
  await expect(cells).toHaveCount(2);
  await expect(page.getByText("Vertical grouped bars")).toBeVisible();
  await expect(page.getByText("Horizontal grouped bars")).toBeVisible();

  const gpuError = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)));
    const canvas = document.querySelector("canvas");
    const gl = canvas.getContext("webgl2");
    gl.finish();
    return gl.getError();
  });
  expect(gpuError).toBe(0);
  const canvasImage = await page.locator("canvas").screenshot();
  expect(canvasImage.byteLength).toBeGreaterThan(5000);

  const horizontalCategoryAxis = cells.nth(1).locator("[data-x-axis]");
  const horizontalValueAxis = cells.nth(1).locator("[data-y-axis]");
  await expect(horizontalCategoryAxis).toHaveCSS("left", "0px");
  await expect(horizontalCategoryAxis).toHaveCSS("width", "128px");
  await expect(horizontalValueAxis).toHaveCSS("bottom", "0px");
  await expect(cells.first().locator("[data-category-label]")).toHaveCount(6);
  await expect(cells.nth(1).locator("[data-category-label]")).toHaveCount(6);
  await expect(
    cells.nth(1).locator("[data-category-label]", { hasText: "Gemini 3.5" }),
  ).toBeVisible();

  await cells.first().hover({ position: { x: 220, y: 150 } });
  await expect(page.locator("[data-crosshair-tooltip]")).toBeVisible();
  await expect(page.getByText("Vertical A")).toBeVisible();
  await expect(page.locator("[data-crosshair-tooltip]")).toContainText(
    /MODEL: (Gemini 3\.5|GPT-5\.6|Claude 4\.5|Llama 4|Mistral Large|Command R\+)/,
  );

  await cells.nth(1).hover({ position: { x: 220, y: 150 } });
  await expect(page.getByText("Horizontal A")).toBeVisible();
  await cells.nth(1).click({ position: { x: 220, y: 150 } });
  await expect(page.getByRole("button", { name: "Maximize chart" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Draw trendline" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Toggle moving average" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hidden marker" })).toHaveCount(0);
  await expect(page.locator("[data-drawing-line]")).toHaveCount(0);
  await expect(page.locator("[data-latest-lines] > *")).toHaveCount(0);

  const initialSpan = await page.evaluate(() => {
    const state = window.alienchartsBarsExample.controller.viewStates
      .get("horizontal-bars");
    return state.xMax - state.xMin;
  });
  const horizontalBox = await cells.nth(1).boundingBox();
  await page.mouse.move(horizontalBox.x + 220, horizontalBox.y + 150);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => {
    const state = window.alienchartsBarsExample.controller.viewStates
      .get("horizontal-bars");
    return state.xMax - state.xMin;
  })).toBeLessThan(initialSpan);
  await page.getByRole("button", { name: "Reset chart" }).click();
  await expect.poll(() => page.evaluate(() => {
    const state = window.alienchartsBarsExample.controller.viewStates
      .get("horizontal-bars");
    return state.xMax - state.xMin;
  })).toBeCloseTo(initialSpan, 5);

  for (const [index, chartId] of [
    [0, "vertical-bars"],
    [1, "horizontal-bars"],
  ]) {
    const initialView = await page.evaluate((id) => {
      const { controller } = window.alienchartsBarsExample;
      const state = controller.viewStates.get(id);
      return {
        scale: controller.yScales.get(id),
        span: state.xMax - state.xMin,
      };
    }, chartId);
    const box = await cells.nth(index).boundingBox();
    await page.mouse.move(box.x + 220, box.y + 150);
    await page.keyboard.down("Shift");
    await page.mouse.wheel(0, -400);
    await page.keyboard.up("Shift");
    await expect.poll(() => page.evaluate((id) =>
      window.alienchartsBarsExample.controller.yScales.get(id),
    chartId)).toBeLessThan(initialView.scale);
    const categorySpan = await page.evaluate((id) => {
      const state = window.alienchartsBarsExample.controller.viewStates.get(id);
      return state.xMax - state.xMin;
    }, chartId);
    expect(categorySpan).toBeCloseTo(initialView.span, 5);
    await page.evaluate((id) =>
      window.alienchartsBarsExample.controller.resetChart(id),
    chartId);
  }

  await page.getByRole("button", { name: "Maximize chart" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toHaveCount(0);

  const previousMax = await page.evaluate(() =>
    window.alienchartsBarsExample.controller.viewStates
      .get("horizontal-bars").xMax);
  await page.evaluate(() => window.alienchartsBarsExample.append());
  await expect.poll(() =>
    page.evaluate(() =>
      window.alienchartsBarsExample.charts[0].series[0].length),
  ).toBe(7);
  await expect(
    cells.nth(1).locator("[data-category-label]", { hasText: "Nova Pro" }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsBarsExample.controller.viewStates
      .get("horizontal-bars").xMax),
  ).toBeGreaterThan(previousMax);

  const validationMessage = await page.evaluate(() => {
    try {
      window.alienchartsBarsExample.validateMixedChart();
      return "";
    } catch (error) {
      return error.message;
    }
  });
  expect(validationMessage).toContain("cannot mix line and bar series");
  const orientationMessage = await page.evaluate(() => {
    try {
      window.alienchartsBarsExample.validateMixedOrientation();
      return "";
    } catch (error) {
      return error.message;
    }
  });
  expect(orientationMessage).toContain("cannot mix bar orientations");
  expect(errors).toEqual([]);
});

test("line, area, scatter, and bar renderers safely alternate on one surface", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/examples/mixed.html");
  const cells = page.locator("[data-chart-index]");
  await expect(cells).toHaveCount(8);
  await expect(page.getByText("line-first", { exact: true })).toBeVisible();
  await expect(page.getByText("area-third", { exact: true })).toBeVisible();
  await expect(page.getByText("scatter-fourth", { exact: true })).toBeVisible();
  await expect(page.getByText("scatter-eighth", { exact: true })).toBeVisible();

  const assertGpuSurface = async () => {
    const gpuError = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() =>
        requestAnimationFrame(resolve)));
      const gl = document.querySelector("canvas").getContext("webgl2");
      gl.finish();
      return gl.getError();
    });
    expect(gpuError).toBe(0);
    const image = await page.locator("canvas").screenshot();
    expect(image.byteLength).toBeGreaterThan(8000);
  };

  await assertGpuSurface();
  await cells.nth(2).hover({ position: { x: 220, y: 140 } });
  await expect(page.getByText("area-third series")).toBeVisible();
  await cells.nth(3).hover({ position: { x: 220, y: 140 } });
  await expect(page.getByText("scatter-fourth series")).toBeVisible();
  await cells.nth(5).hover({ position: { x: 220, y: 140 } });
  await expect(page.getByText("bar-sixth series")).toBeVisible();

  await page.evaluate(() => window.alienchartsMixedExample.reverse());
  await expect(page.getByText("scatter-eighth", { exact: true })).toBeVisible();
  await assertGpuSurface();
  await cells.nth(7).hover({ position: { x: 220, y: 140 } });
  await expect(page.getByText("line-first series")).toBeVisible();
  expect(errors).toEqual([]);
});

test("area charts render, append, and retain line-chart interactions", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/areas.html");
  const cell = page.locator("[data-chart-index]");
  await expect(cell).toHaveCount(1);
  await expect(page.locator("canvas")).toHaveAttribute("width", /[1-9]/);

  const gpuError = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)));
    const gl = document.querySelector("canvas").getContext("webgl2");
    gl.finish();
    return gl.getError();
  });
  expect(gpuError).toBe(0);
  const image = await page.locator("canvas").screenshot();
  expect(image.byteLength).toBeGreaterThan(5000);

  await cell.hover({ position: { x: 250, y: 160 } });
  await expect(page.locator("[data-crosshair-tooltip]")).toBeVisible();
  await expect(page.getByText("Primary area")).toBeVisible();
  await cell.click({ position: { x: 250, y: 160 } });
  await expect(page.getByRole("button", { name: "Draw trendline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle moving average" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Area marker" })).toBeVisible();
  await expect(page.locator("[data-latest-lines] > *")).toHaveCount(2);

  const previousLength = await page.evaluate(() =>
    window.alienchartsAreasExample.primary.length);
  await page.evaluate(() => window.alienchartsAreasExample.append());
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsAreasExample.primary.length)).toBe(previousLength + 1);
  await page.getByRole("button", { name: "Maximize chart" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await page.evaluate(() => window.alienchartsAreasExample.controller.destroy());
  await expect(page.locator("#app > *")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("scatter charts render, append, and retain line-chart interactions", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/scatter.html");
  const cell = page.locator("[data-chart-index]");
  await expect(cell).toHaveCount(1);
  await expect(page.locator("canvas")).toHaveAttribute("width", /[1-9]/);

  const assertGpuSurface = async () => {
    const gpuError = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() =>
        requestAnimationFrame(resolve)));
      const gl = document.querySelector("canvas").getContext("webgl2");
      gl.finish();
      return gl.getError();
    });
    expect(gpuError).toBe(0);
  };
  await assertGpuSurface();
  const image = await page.locator("canvas").screenshot();
  expect(image.byteLength).toBeGreaterThan(5000);

  await cell.hover({ position: { x: 250, y: 160 } });
  await expect(page.locator("[data-crosshair-tooltip]")).toBeVisible();
  await expect(page.getByText("Primary scatter")).toBeVisible();
  await cell.click({ position: { x: 250, y: 160 } });
  await expect(page.getByRole("button", { name: "Draw trendline" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle moving average" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Scatter marker" })).toBeVisible();
  await expect(page.locator("[data-latest-lines] > *")).toHaveCount(2);

  await page.getByRole("button", { name: "Toggle moving average" }).click();
  await assertGpuSurface();
  const previousLength = await page.evaluate(() =>
    window.alienchartsScatterExample.primary.length);
  await page.evaluate(() => window.alienchartsScatterExample.append());
  await expect.poll(() => page.evaluate(() =>
    window.alienchartsScatterExample.primary.length)).toBe(previousLength + 1);
  await page.getByRole("button", { name: "Maximize chart" }).click();
  await expect(page.locator("[data-aliencharts-fullscreen]")).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen" }).click();
  await page.evaluate(() =>
    window.alienchartsScatterExample.controller.destroy());
  await expect(page.locator("#app > *")).toHaveCount(0);
  expect(errors).toEqual([]);
});
