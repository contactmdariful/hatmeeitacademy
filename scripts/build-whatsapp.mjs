// Bundles the WhatsApp connector into one file so the server needs only a Node.js binary (no npm install).
import { build } from 'esbuild';
import { cpSync } from 'node:fs';

await build({
  entryPoints: ['whatsapp/connector.mjs'],
  outfile: 'whatsapp/dist/connector.mjs',
  bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'warning',
  external: ['sharp', 'jimp', 'link-preview-js', 'qrcode-terminal', 'audio-decode', 'pino-pretty'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; import { fileURLToPath as __fu } from 'node:url'; import { dirname as __dn } from 'node:path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);" },
});
// baileys-core loads its WebAssembly from a `wasm/` folder next to the running file.
cpSync('node_modules/baileys-core/dist/wasm', 'whatsapp/dist/wasm', { recursive: true });
console.log('whatsapp connector bundled');
