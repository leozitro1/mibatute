/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'forest-green': 'var(--brand-green)',
        'treasure-gold': 'var(--brand-gold)',
        'smoke-white': 'var(--page-background)',
      },
    },
  },
  plugins: [],
}