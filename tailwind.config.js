/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        urdu: ['"Noto Sans Arabic"', 'Tahoma', 'sans-serif'],
        padUrdu: ['"Noto Nastaliq Urdu"', 'serif']
      },
      colors: {
        shc: {
          navy: '#1b1f5c',
          teal: '#0d9488',
          lime: '#76b82a',
          red: '#d32f2f',
          qual: '#15673f'
        }
      }
    }
  },
  plugins: []
};
