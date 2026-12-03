import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {
  renderCategoryPieChart,
  type CategoryPieOptions,
  type CategorySlice,
} from './charts/categoryPieChart.ts';
import {
  renderMarginLineChart,
  type MarginLineOptions,
  type MarginSeries,
} from './charts/marginLineChart.ts';

declare global {
  interface Window {
    renderCategoryPieChart?: (
      container: HTMLElement | null,
      data: CategorySlice[],
      options?: CategoryPieOptions,
    ) => void;
    renderMarginLineChart?: (
      container: HTMLElement | null,
      series: MarginSeries[],
      options?: MarginLineOptions,
    ) => void;
    __onD3PieReady?: () => void;
    __onD3MarginReady?: () => void;
  }
}

window.renderCategoryPieChart = renderCategoryPieChart;
window.renderMarginLineChart = renderMarginLineChart;
if (typeof window.__onD3PieReady === 'function') {
  window.__onD3PieReady();
}
if (typeof window.__onD3MarginReady === 'function') {
  window.__onD3MarginReady();
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
