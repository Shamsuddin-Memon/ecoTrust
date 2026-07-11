// Shared Chart.js registration so any page can render charts.
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);

export const GREEN = '#16a34a';
export const GREEN_LIGHT = 'rgba(34, 197, 94, 0.18)';
export const AMBER = '#d97706';

export { Line, Bar, Doughnut };
