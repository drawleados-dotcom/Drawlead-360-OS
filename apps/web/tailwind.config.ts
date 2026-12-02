import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef2ff',
          100: '#e0e7ff',
          200: '#c7d2fe',
          300: '#a5b4fc',
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
          800: '#3730a3',
          900: '#312e81',
          950: '#1e1b4b',
        },
        // Drawlead company colours (drawlead.com)
        drawlead: {
          mint: '#DAF1E5',
          light: '#32B46F',
          DEFAULT: '#1D7A49',
          dark: '#0C2A1C',
        },
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'star-rise': {
          '0%': { transform: 'translateY(0) rotate(0deg)', opacity: '0' },
          '15%, 75%': { opacity: '1' },
          '100%': { transform: 'translateY(-105dvh) rotate(180deg)', opacity: '0' },
        },
      },
      animation: {
        float: 'float 3s ease-in-out infinite',
        'star-rise': 'star-rise 3s ease-out both',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
