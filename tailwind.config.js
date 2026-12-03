/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.js'],
  theme: { extend: {} },
  plugins: [],
  // 0323: hover: utilities only where a pointer can hover, so a tap on a phone leaves no stuck hover.
  // Tailwind emits `(hover: hover) and (pointer: fine)`; our own CSS uses `(hover: hover)`. Both
  // agree on phones and mouse desktops (tests/unit/hover-media.test.js checks this flag stays on).
  future: { hoverOnlyWhenSupported: true },
};
