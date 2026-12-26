/**
 * Canvas chart colors (row 98 token source). Chart.js draws to <canvas>, where CSS
 * custom properties cannot be used, so chart palettes live here as the single
 * documented exception to the no-literal-hex gate for component code.
 */
export const CHART_THEME = {
  barFill: 'rgba(79, 70, 229, 0.75)',
  barHover: 'rgba(79, 70, 229, 1)',
  barBorder: 'rgba(79, 70, 229, 1)',
  axisTick: '#4b5563',
  grid: '#e5e7eb',
  tooltipBackground: '#1f2937',
  tooltipTitle: '#ffffff',
  tooltipBody: '#e5e7eb',
} as const;
