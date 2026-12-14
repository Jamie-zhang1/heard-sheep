import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        paper: "#fbfbfa",
        ink: "#353533",
        muted: "#636360",
        line: "#d8d8d5",
        brand: "#383836",
        "brand-light": "#efefed",
        "surface-2": "#efefed",
        "ink-2": "#636360",
        "tag-green": "#efefed",
        "tag-amber": "#efefed",
        "tag-red": "#efefed",
        "tag-blue": "#efefed"
      },
      fontFamily: {
        sans: [
          "Noto Sans SC",
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif"
        ]
      },
      boxShadow: {
        sheep: "0 18px 40px rgba(26,25,22,0.10)",
        card: "0 2px 12px rgba(26,25,22,0.06)",
        btn: "0 4px 20px rgba(54,54,52,0.18)",
        record: "0 8px 40px rgba(30,30,30,0.18)"
      }
    }
  },
  plugins: []
};

export default config;
