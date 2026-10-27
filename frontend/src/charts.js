// Shared Chart.js registration so any page can render charts.
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);
ChartJS.defaults.font.family = "'Inter', 'Segoe UI', system-ui, sans-serif";
ChartJS.defaults.color = '#6b7280';

export const GREEN = '#16a34a';
export const GREEN_LIGHT = 'rgba(34, 197, 94, 0.18)';
export const AMBER = '#d97706';
export const PALETTE = ['#16a34a', '#22c55e', '#4ade80', '#86efac', '#15803d', '#166534', '#bbf7d0', '#14532d'];

export { Line, Bar, Doughnut };
