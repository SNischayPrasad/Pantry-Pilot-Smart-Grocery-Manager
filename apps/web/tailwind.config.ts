import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FBF7F0',
        cream: '#F3ECDF',
        ink: { DEFAULT: '#1D2621', soft: '#4A564F', mute: '#7D877F' },
        leaf: { 50: '#EEF5EF', 100: '#D6E8DA', 200: '#A9CFB1', 500: '#2F7A4D', 600: '#23633D', 700: '#1B4D30', 800: '#143A24' },
        turmeric: { 100: '#FBEFD6', 400: '#EDB54E', 500: '#E1A12F', 600: '#B97F19' },
        tomato: { 100: '#FBE3DD', 500: '#D9472B', 600: '#B83A21' },
        line: '#E6DDCC',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(29,38,33,0.04), 0 8px 24px -12px rgba(29,38,33,0.12)',
        lift: '0 14px 40px -16px rgba(20,58,36,0.35)',
      },
      borderRadius: { xl2: '1.25rem' },
    },
  },
  plugins: [],
} satisfies Config;
