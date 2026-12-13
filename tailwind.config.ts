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
        paper: "#F5F6FA",
        ink: "#171923",
        muted: "#51576B",
        line: "#DDE0E9",
        brand: "#3345D4",
        "brand-light": "#E8ECFF",
        "surface-2": "#ECEEF6",
        "ink-2": "#51576B",
        "tag-green": "#E8ECFF",
        "tag-amber": "#FFF0D6",
        "tag-red": "#FDECEA",
        "tag-blue": "#E8F1FD"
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
        btn: "0 4px 20px rgba(124,111,247,0.28)",
        record: "0 8px 40px rgba(124,111,247,0.35)"
      }
    }
  },
  plugins: []
};

export default config;
