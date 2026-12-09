import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild-wasm';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.join(__dirname, 'dist');
const assetsDir = path.join(distDir, 'assets');

export async function runBuild({ minify = true } = {}) {
  const start = Date.now();
  fs.mkdirSync(assetsDir, { recursive: true });

  // 1. Compile CSS with Tailwind v3 + PostCSS (pure JS, zero native DLLs)
  const cssIn = fs.readFileSync(path.join(__dirname, 'src', 'index.css'), 'utf8');
  const cssResult = await postcss([
    tailwindcss(path.join(__dirname, 'tailwind.config.cjs')),
    autoprefixer(),
  ]).process(cssIn, {
    from: path.join(__dirname, 'src', 'index.css'),
    to: path.join(assetsDir, 'app.css'),
  });
  fs.writeFileSync(path.join(assetsDir, 'app.css'), cssResult.css, 'utf8');

  // 2. Bundle React/JSX app with esbuild-wasm (pure WASM, zero native DLLs)
  await esbuild.build({
    absWorkingDir: __dirname,
    entryPoints: ['src/main.jsx'],
    bundle: true,
    format: 'esm',
    minify,
    sourcemap: false,
    target: ['es2020'],
    jsx: 'automatic',
    loader: { '.js': 'jsx', '.jsx': 'jsx' },
    define: {
      'process.env.NODE_ENV': JSON.stringify(minify ? 'production' : 'development'),
    },
    outfile: 'dist/assets/app.js',
    // Ignore CSS import inside JS since we emit assets/app.css directly
    plugins: [
      {
        name: 'ignore-css',
        setup(build) {
          build.onResolve({ filter: /\.css$/ }, () => ({
            path: 'ignored-css',
            namespace: 'ignore-css',
          }));
          build.onLoad({ filter: /.*/, namespace: 'ignore-css' }, () => ({
            contents: '',
            loader: 'js',
          }));
        },
      },
    ],
  });

  // 3. Emit index.html with automatic cache-busting query string so GitHub Pages always loads fresh assets
  const buildVersion = String(Date.now());
  const htmlIn = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const htmlOut = htmlIn
    .replace('./assets/app.css', `./assets/app.css?v=${buildVersion}`)
    .replace('./assets/app.js', `./assets/app.js?v=${buildVersion}`);
  fs.writeFileSync(path.join(distDir, 'index.html'), htmlOut, 'utf8');

  const elapsed = Date.now() - start;
  const jsSizeKb = (fs.statSync(path.join(assetsDir, 'app.js')).size / 1024).toFixed(1);
  const cssSizeKb = (fs.statSync(path.join(assetsDir, 'app.css')).size / 1024).toFixed(1);
  console.log(`Built web/dist in ${elapsed}ms (app.js: ${jsSizeKb} KB, app.css: ${cssSizeKb} KB)`);
}

// Run directly when executed via `node build.mjs`
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runBuild({ minify: true }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
