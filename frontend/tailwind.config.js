/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{ts,tsx,js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#f7f9ff',
        midnight: '#1f232d',
        slate: {
          950: '#0f172a',
        },
      },
      boxShadow: {
        floating: '0 20px 45px rgba(15, 23, 42, 0.18)',
      },
    },
  },
  plugins: [],
}

