// Browser preview for individual screens, so UI/design changes can be
// checked without a phone or emulator. NOT part of the shipped app -
// the real app still builds through Metro/Gradle/Xcode as normal.
//
// No @vitejs/plugin-react here: it silently refuses to Babel-transform
// plain .js files (RN's convention) regardless of `include` overrides.
// Vite's built-in esbuild transform handles JSX-in-.js directly and
// reliably - the tradeoff is a full page reload instead of Fast Refresh
// on save, which is fine for visual review.
import { defineConfig } from 'vite';
import path from 'path';
import esbuild from 'esbuild';

// Vite's built-in esbuild transform only claims .ts/.jsx/.tsx by default -
// plain .js (RN's convention, used throughout this codebase) passes through
// untouched, so JSX inside it reaches import-analysis unparsed. Force it
// through esbuild's jsx loader ourselves.
function jsxInJs() {
  return {
    name: 'jsx-in-js',
    enforce: 'pre',
    async transform(code, id) {
      if (id.includes('node_modules') || !id.endsWith('.js')) return null;
      const result = await esbuild.transform(code, {
        loader: 'jsx',
        jsx: 'transform',
        sourcefile: id,
        sourcemap: true,
      });
      return { code: result.code, map: result.map };
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, 'preview'),
  plugins: [jsxInJs()],
  resolve: {
    // Plain string keys in Vite's alias map already only match the exact
    // specifier or a "<key>/..." subpath (no webpack-style `$` suffix
    // needed/supported) - so this won't accidentally catch react-native-svg
    // or react-native-screens.
    alias: {
      'react-native-svg': path.resolve(__dirname, 'preview/shims/react-native-svg.js'),
      'react-native': 'react-native-web',
    },
    extensions: ['.web.js', '.web.jsx', '.web.ts', '.web.tsx', '.mjs', '.js', '.jsx', '.ts', '.tsx', '.json'],
  },
  esbuild: {
    loader: 'jsx',
    include: /\.[jt]sx?$/,
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: { '.js': 'jsx' },
    },
  },
  define: {
    __DEV__: JSON.stringify(true),
    global: 'globalThis',
  },
  server: {
    port: 5173,
  },
});
