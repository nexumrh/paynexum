import { build } from 'esbuild';
import { fileURLToPath } from 'url';
const mock = fileURLToPath(new URL('./mock-admin.js', import.meta.url));
await build({ entryPoints: ['src/index.js'], bundle: true, format: 'esm', platform: 'neutral', mainFields: ['module', 'main'], outfile: 'teste/servidor-teste.mjs', logLevel: 'warning',
  plugins: [{ name: 'mock', setup(b) { b.onResolve({ filter: /firebase-rest\.js$/ }, () => ({ path: mock })); } }] });
console.log('ok');
