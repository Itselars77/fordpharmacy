/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        emerald: {
          950: '#052e20',
          900: '#064e36',
          800: '#086044',
          700: '#087a55',
          600: '#0b9667',
          500: '#10b981',
          400: '#34d399',
          300: '#6ee7b7',
          100: '#d1fae5',
          50: '#ecfdf5',
        },
      },
    },
  },
  plugins: [],
};