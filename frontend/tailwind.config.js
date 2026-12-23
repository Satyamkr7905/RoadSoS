/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      colors: {
        // Light surface palette. 950 = page background (lightest),
        // increasing numbers get progressively a touch deeper for layering.
        ink: {
          950: "#eef2fb",
          900: "#f4f7fd",
          800: "#ffffff",
          700: "#f1f5fb",
          600: "#e6ecf6",
          500: "#dbe3f0",
        },
        accent: {
          rose: "#e11d57",
          amber: "#d97706",
          teal: "#0d9488",
          violet: "#7c3aed",
          cyan: "#0891b2",
        },
      },
      boxShadow: {
        glow: "0 8px 28px -10px rgba(225,29,87,0.45)",
        card: "0 12px 32px -18px rgba(30,41,59,0.28)",
      },
      animation: {
        pulseRing: "pulseRing 2s ease-out infinite",
        floatY: "floatY 6s ease-in-out infinite",
        shimmer: "shimmer 2.4s linear infinite",
      },
      keyframes: {
        pulseRing: {
          "0%": { transform: "scale(0.8)", opacity: "0.6" },
          "80%, 100%": { transform: "scale(1.8)", opacity: "0" },
        },
        floatY: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
      },
    },
  },
  plugins: [],
};
