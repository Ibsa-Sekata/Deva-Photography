/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette for Deva Photography
        brand: {
          50:  '#fdf8f0',
          100: '#faefd9',
          200: '#f4dca8',
          300: '#ecc36d',
          400: '#e3a63a',
          500: '#d4891e',
          600: '#b96c14',
          700: '#9a5213',
          800: '#7d4116',
          900: '#673717',
        },
      },
    },
  },
  plugins: [],
};
