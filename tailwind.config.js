/** @type {import('tailwindcss').Config} */
// FIX-0037: Tailwind se compila en el build (antes se cargaba desde cdn.tailwindcss.com).
export default {
  content: [
    './index.html',
    './App.tsx',
    './index.tsx',
    './components/**/*.{ts,tsx}',
    './contexts/**/*.{ts,tsx}',
    './services/**/*.{ts,tsx}',
    './utils/**/*.{ts,tsx}',
  ],
  theme: { extend: {} },
  plugins: [],
};
