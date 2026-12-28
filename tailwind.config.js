/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/renderer/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cv: {
          bg: 'var(--cv-bg)',
          sidebar: 'var(--cv-sidebar)',
          card: 'var(--cv-card)',
          'card-hover': 'var(--cv-card-hover)',
          border: 'var(--cv-border)',
          primary: '#4F7CFF',
          purple: '#8B5CF6',
          teal: '#14B8A6',
          text: 'var(--cv-text)',
          muted: 'var(--cv-muted)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
