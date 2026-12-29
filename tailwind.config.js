/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          50: '#FCFBF7',
          100: '#F7F3E9',
          200: '#EFE8D8',
          300: '#E2D6BE',
          400: '#CBB998',
        },
        ink: {
          900: '#1F1E1B',
          800: '#33312C',
          700: '#4A463F',
          500: '#756F63',
          400: '#9C9486',
        },
        cinnabar: {
          50: '#FDF3F1',
          100: '#FBE4DF',
          500: '#B83B2B',
          600: '#9E2E20',
          700: '#7F2317',
        },
        indigo: {
          50: '#F2F5F7',
          100: '#E2E9EE',
          500: '#3B596A',
          600: '#2D4654',
          700: '#21343F',
        },
        gold: {
          100: '#F8F0DC',
          500: '#B5893A',
          600: '#946E29',
        },
        jade: {
          50: '#F1F6F3',
          100: '#DFECE5',
          500: '#3F6E58',
          600: '#2F5744',
        },
      },
      fontFamily: {
        serif: ['"Noto Serif SC"', '"Source Han Serif SC"', '"Songti SC"', 'SimSun', 'serif'],
        sans: ['"PingFang SC"', '"Microsoft YaHei"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
