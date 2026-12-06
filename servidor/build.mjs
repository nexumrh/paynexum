// Empacota o servidor do Nexum Pay num arquivo só (servidor-colar.js), para colar no editor do Cloudflare Worker.
import { build } from 'esbuild';
await build({ entryPoints: ['src/index.js'], bundle: true, format: 'esm', target: 'es2022', platform: 'neutral', mainFields: ['module', 'main'], outfile: 'servidor-colar.js', legalComments: 'none', minify: true, keepNames: true,
  banner: { js: '// NEXUM PAY — servidor para o Cloudflare Workers. Cole este arquivo inteiro no editor do Worker "nexum-pay" e clique em Implantar.\n// Gerado por servidor/build.mjs a partir de servidor/src; não edite à mão.' } });
console.log('servidor-colar.js gerado');
