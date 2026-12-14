/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#06090c', panel: '#0b1116', panel2: '#0e161d',
        line: 'rgba(232,238,242,0.09)', paper: '#e9eff3',
        muted: '#96a6b1', faint: '#647684',
        cyan: { DEFAULT: '#25c2e8', soft: '#7dd8f0', deep: '#0e7490' },
        teal2: '#2ec4b6',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
