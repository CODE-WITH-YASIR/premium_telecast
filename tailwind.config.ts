import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        background: "#070A12",
        surface: {
          DEFAULT: "#0D1322",
          secondary: "#121A2E",
          tertiary: "#18223A",
        },
        primary: {
          DEFAULT: "#22D3EE",
          hover: "#38BDF8",
        },
        secondary: {
          DEFAULT: "#818CF8",
        },
        accent: {
          coral: "#FF5E3A",
          amber: "#FFB703",
          crimson: "#FF3B5C",
          violet: "#A78BFA",
        },
        border: {
          DEFAULT: "rgba(148,163,184,0.14)",
          hover: "rgba(34,211,238,0.38)",
        },
        muted: "#94A3B8",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-1000px 0" },
          "100%": { backgroundPosition: "1000px 0" },
        },
        "live-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.4" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 2s infinite linear",
        "live-pulse": "live-pulse 2s ease-in-out infinite",
        "fade-in": "fade-in 0.3s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
