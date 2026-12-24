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
        // The phone app's warm off-white canvas, under white cards with soft shadows.
        canvas: "#f7f5f0",
        line: "#e6e8e4",
        muted: "#737373",
        // Passport palette: the cover green for dark surfaces, brass foil for small highlights only.
        forest: { DEFAULT: "#0b2e28", soft: "#123c34" },
        // deep = brass for text and warnings on light backgrounds (meets 4.5:1 on soft).
        brass: { DEFAULT: "#b08a52", soft: "#f3ece1", deep: "#7a5a2c" },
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
      // One motion language: things arrive on a soft decelerating curve and leave
      // faster than they came. Entrances use `backwards` fill so no transform
      // lingers afterwards (a leftover transform would trap position:fixed children).
      // Global reduced-motion rules in globals.css shorten all of these to ~0.
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      animation: {
        'fade-in': 'fadeIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'page-in': 'pageIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'overlay-in': 'fadeIn 0.2s ease-out backwards',
        'overlay-out': 'fadeOut 0.18s ease-in forwards',
        'pop-in': 'popIn 0.26s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'pop-out': 'popOut 0.18s ease-in forwards',
        'sheet-in': 'sheetIn 0.34s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'sheet-out': 'sheetOut 0.2s ease-in forwards',
        'menu-in': 'menuIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'slide-up': 'slideUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        rise: 'rise 0.8s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'book-open': 'bookOpen 0.55s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'book-close': 'bookClose 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'stamp-in': 'stampIn 0.32s cubic-bezier(0.34, 1.4, 0.64, 1) backwards',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        bookOpen: {
          '0%': { opacity: '0', transform: 'perspective(1600px) rotateY(-22deg) scale(0.96)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        bookClose: {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        stampIn: {
          '0%': { opacity: '0', transform: 'scale(1.45)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeOut: {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        pageIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        popOut: {
          '0%': { opacity: '1', transform: 'scale(1)' },
          '100%': { opacity: '0', transform: 'translateY(4px) scale(0.98)' },
        },
        sheetIn: {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        sheetOut: {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(100%)' },
        },
        menuIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(16px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
