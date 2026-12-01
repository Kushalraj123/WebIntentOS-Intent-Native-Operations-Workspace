/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#070A11',
          900: '#0C111D',
          850: '#111827',
          800: '#161F33',
          700: '#1E293B'
        },
        electric: {
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB'
        },
        cyanpulse: {
          400: '#22D3EE',
          500: '#06B6D4'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace']
      },
      boxShadow: {
        glow: '0 0 24px -4px rgba(59, 130, 246, 0.35)',
        'glow-cyan': '0 0 20px -4px rgba(34, 211, 238, 0.3)'
      }
    }
  },
  plugins: []
};
