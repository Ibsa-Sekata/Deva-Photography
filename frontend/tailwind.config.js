/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      colors: {
        // Brand gold palette for Deva Photography
        brand: {
          50:  '#fdf8f0',
          100: '#faefd9',
          200: '#f4dca8',
          300: '#ecc36d',
          400: '#e3a63a',
          500: '#d4962a',
          600: '#b97719',
          700: '#9a5a14',
          800: '#7d4616',
          900: '#673a17',
        },
        studio: {
          navy: '#111622',
          charcoal: '#151A25',
          slate: '#1E2535',
          canvas: '#F6F7FB',
          amethyst: '#6D28D9',
        },
        // Design 7 Premium Hybrid Luxury palette
        luxury: {
          charcoal: '#151515',
          obsidian: '#0B0B0B',
          cream: '#F8F4ED',
          ivory: '#FFFCF7',
          gold: '#C8A46A',
          bronze: '#A9824D',
          warmgray: '#817B72',
        },
      },
      boxShadow: {
        card: '0 4px 20px -2px rgba(17, 22, 34, 0.06)',
        glow: '0 8px 30px -4px rgba(212, 150, 42, 0.25)',
      },
    },
  },
  plugins: [],
};
