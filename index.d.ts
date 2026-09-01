export type NumericArray =
  | number[]
  | Float32Array
  | Float64Array
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array;

export type SeriesTagTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "destructive";

export interface SeriesTag {
  label: string;
  tone?: SeriesTagTone;
}

export interface SeriesOptions {
  id: string;
  name?: string;
  color?: string;
  tags?: Array<string | SeriesTag>;
  x?: NumericArray;
  y?: NumericArray;
  maxLevels?: number;
}

export interface LineSeriesOptions extends SeriesOptions {
  lineStyle?: "solid" | "dashed" | "dotted";
}

export interface AreaSeriesOptions extends SeriesOptions {
  fillOpacity?: number;
}

export interface ScatterSeriesOptions extends SeriesOptions {
  pointSize?: number;
  pointOpacity?: number;
  pointStrokeColor?: string;
  pointStrokeWidth?: number;
}

export interface VisibleSeriesPoints {
  x: Float64Array;
  y: Float32Array;
  bucketSize: number;
  pointCount: number;
}

export class LineSeries {
  constructor(options: LineSeriesOptions);

  id: string;
  name: string;
  color: string;
  tags: Array<string | SeriesTag>;
  lineStyle: "solid" | "dashed" | "dotted";
  maxLevels: number;
  readonly type: "line";
  readonly length: number;
  rawX: Float64Array;
  rawY: Float32Array;

  append(xValues: NumericArray, yValues: NumericArray): void;
  getVisiblePoints(
    xMin: number,
    xMax: number,
    pixelWidth: number,
  ): VisibleSeriesPoints;
}

export class AreaSeries {
  constructor(options: AreaSeriesOptions);

  id: string;
  name: string;
  color: string;
  tags: Array<string | SeriesTag>;
  fillOpacity: number;
  maxLevels: number;
  readonly type: "area";
  readonly length: number;
  rawX: Float64Array;
  rawY: Float32Array;

  append(xValues: NumericArray, yValues: NumericArray): void;
  getVisiblePoints(
    xMin: number,
    xMax: number,
    pixelWidth: number,
  ): VisibleSeriesPoints;
}

export class ScatterSeries {
  constructor(options: ScatterSeriesOptions);

  id: string;
  name: string;
  color: string;
  tags: Array<string | SeriesTag>;
  pointSize: number;
  pointOpacity: number;
  pointStrokeColor: string;
  pointStrokeWidth: number;
  maxLevels: number;
  readonly type: "scatter";
  readonly length: number;
  rawX: Float64Array;
  rawY: Float32Array;

  append(xValues: NumericArray, yValues: NumericArray): void;
  getVisiblePoints(
    xMin: number,
    xMax: number,
    pixelWidth: number,
  ): VisibleSeriesPoints;
}

export type BarOrientation = "vertical" | "horizontal";

export interface BarSeriesOptions extends SeriesOptions {
  orientation?: BarOrientation;
}

export class BarSeries {
  constructor(options: BarSeriesOptions);

  id: string;
  name: string;
  color: string;
  tags: Array<string | SeriesTag>;
  maxLevels: number;
  readonly type: "bar";
  readonly orientation: BarOrientation;
  readonly length: number;
  rawX: Float64Array;
  rawY: Float32Array;

  append(xValues: NumericArray, yValues: NumericArray): void;
  getVisiblePoints(
    xMin: number,
    xMax: number,
    pixelWidth: number,
  ): VisibleSeriesPoints;
}

export interface Chart {
  id: string;
  title: string;
  series: LineSeries[] | AreaSeries[] | BarSeries[] | ScatterSeries[];
  categories?: Array<string | ChartCategory>;
  xAxisLabel?: string;
  pinned?: boolean;
  yRange?: {
    min: number;
    max: number;
  };
  [key: string]: unknown;
}

export interface ChartCategory {
  value: number;
  label: string;
}

export interface DataPoint {
  x: number;
  y: number;
}

export type DrawingTool = "trendline" | "hline" | "vline" | "pin";

export interface DrawingStyle {
  color?: string;
  lineWidth?: number;
  dashPattern?: number[];
  extendLeft?: boolean;
  extendRight?: boolean;
  text?: string;
}

export interface Drawing {
  id: string;
  chartId: string;
  type: DrawingTool;
  start: DataPoint;
  end: DataPoint;
  createdAt?: number;
  style?: DrawingStyle;
}

export interface MovingAverage {
  enabled?: boolean;
  period?: number;
  type?: "ema" | "sma";
  hideBase?: boolean;
}

export interface TopMarker<T = unknown> {
  id?: string | number;
  x?: number;
  step?: number;
  color?: string;
  title?: string;
  ariaLabel?: string;
  data?: T;
  [key: string]: unknown;
}

export interface ChartContextMenuPayload {
  chart: Chart;
  event: MouseEvent;
  point: DataPoint | null;
}

export interface CreateDrawingIdPayload {
  chartId: string;
  type: DrawingTool;
}

export interface ChartGridOptions {
  charts: Chart[];
  columns?: number;
  initialVisiblePoints?: number | null;
  backgroundColor?: string;
  antialiasLines?: boolean;
  gridLines?: boolean | {
    /** Horizontal distance in pixels between vertical grid lines. */
    xSpacing?: number;
    /** Vertical distance in pixels between horizontal grid lines. */
    ySpacing?: number;
  };
  showToolbar?: boolean;
  showLatestValueLine?: boolean;
  /** Maximum numeric digits in Y-axis tick and latest-value labels. Decimal points and signs do not count. */
  latestValueLabelMaxDigits?: number | null;
  /** Highlight a series when its latest-value label is hovered. */
  highlightSeriesOnLatestValueHover?: boolean;
  /** Series IDs to highlight in each chart while fading the other lines. */
  highlightedSeriesIdsByChart?: Record<string, string[]>;
  showTooltips?: boolean;
  followLatest?: boolean;
  followVisibleLatest?: boolean;
  drawings?: Drawing[];
  onDrawingsChange?: (drawings: Drawing[]) => void;
  activeDrawingTool?: DrawingTool | null;
  onActiveDrawingToolChange?: (tool: DrawingTool | null) => void;
  selectedDrawingId?: string | null;
  onSelectedDrawingIdChange?: (drawingId: string | null) => void;
  createDrawingId?: (payload: CreateDrawingIdPayload) => string;
  onClearDrawingsRequest?: (chartId: string) => void;
  onChartContextMenu?: (payload: ChartContextMenuPayload) => void;
  movingAverageByChart?: Record<string, MovingAverage>;
  onMovingAverageToggle?: (chartId: string) => void;
  onMovingAverageChange?: (
    chartId: string,
    movingAverage: MovingAverage,
  ) => void;
  seriesOrderByChart?: Record<string, number[]>;
  topMarkers?: TopMarker[];
  onTopMarkerClick?: (marker: TopMarker) => void;
  xAxisLabel?: string;
  disableDrawings?: boolean;
  formatXTick?: (value: number) => string;
  formatXValue?: (value: number) => string;
  formatYValue?: (value: number) => string;
}

export interface MockChartsOptions {
  chartCount?: number;
  seriesPerChart?: number;
  pointCount?: number;
}

export function createLineSeries(options: LineSeriesOptions): LineSeries;
/** @deprecated Use createLineSeries for explicit line-series naming. */
export function createSeries(options: LineSeriesOptions): LineSeries;
export function createAreaSeries(options: AreaSeriesOptions): AreaSeries;
export function createBarSeries(options: BarSeriesOptions): BarSeries;
export function createScatterSeries(options: ScatterSeriesOptions): ScatterSeries;
export function createMockCharts(options?: MockChartsOptions): Chart[];
