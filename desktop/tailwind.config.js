/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        dark: {
          bg: '#181825',
          card: '#1e1e2e',
          surface: '#252538',
          border: '#313244',
          text: '#cdd6f4',
          muted: '#a6adc8'
        }
      }
    },
  },
  plugins: [],
}
