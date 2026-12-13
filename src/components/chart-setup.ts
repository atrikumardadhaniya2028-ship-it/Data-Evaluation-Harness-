import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);
ChartJS.defaults.font.family = "Arial, Helvetica, sans-serif";
ChartJS.defaults.font.size = 11;
ChartJS.defaults.color = "#475569";
ChartJS.defaults.animation = { duration: 250 };

export const C = {
  navy: "#1B365D",
  green: "#2A785E",
  sponsor: "#203650",
  teal: "#23667F",
  amber: "#B27D2F",
  red: "#AB594C",
  mint: "#D7ECE3",
  panel: "#EEF2F7",
  grid: "#E5E9F0",
};
