/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        forest: { 700: '#0a5a4c', 800: '#053f33', 900: '#03342a', 950: '#022a21' },
        brand: { DEFAULT: '#0f766e', 600: '#0b5d4f', 500: '#0e9488', 100: '#e0f0ec' },
        gold: { DEFAULT: '#d4a24c', 300: '#f0cf85' },
        canvas: '#f4f6f5',
        ink: { DEFAULT: '#0d2a23', soft: '#5d7069' },
        tenant: '#4f46e5',
        owner: '#b45309',
      },
      boxShadow: { card: '0 6px 24px -10px rgba(5,63,51,.18)', gold: '0 8px 20px -8px rgba(212,162,76,.7)' },
    },
  },
  plugins: [],
};
