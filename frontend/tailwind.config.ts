import type { Config } from "tailwindcss";

export default {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // WandrAI palette. Use these instead of raw hex values.
        // signal = brand green (primary buttons, white text on it); mint = check marks and soft tints.
        ink: { DEFAULT: "#121212", soft: "#2b2b2b" },
        signal: { DEFAULT: "#0f5246", hover: "#0b4037" },
        mint: { DEFAULT: "#46c98a", soft: "#e8f6ef" },
        fog: "#f4f5f2",
        line: "#e6e8e4",
        muted: "#737373",
        // Passport palette: the cover green for dark surfaces, brass foil for small highlights only.
        forest: { DEFAULT: "#0b2e28", soft: "#123c34" },
        brass: { DEFAULT: "#b08a52", soft: "#f3ece1" },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        serif: ['var(--font-display)', 'Newsreader', 'Georgia', 'serif'],
      },
      // Lighter type across the app, as in the reference design.
      fontWeight: {
        semibold: '500',
        bold: '600',
      },
      letterSpacing: {
        tighter: '0',
        tight: '0',
      },
      animation: {
        'fade-in': 'fadeIn 0.8s ease-in-out',
        'slide-up': 'slideUp 0.6s ease-out',
        'slide-in': 'slideIn 0.6s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-20px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
