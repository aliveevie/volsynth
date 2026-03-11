/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "cr-low": "#22c55e",
        "cr-med": "#eab308",
        "cr-high": "#ef4444",
      },
    },
  },
  plugins: [],
};
