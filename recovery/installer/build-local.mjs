// Build only. No app listener, database connection or production credentials.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const [root, runtime] = process.argv.slice(2);
if (!root || !runtime || !path.isAbsolute(root) || !path.isAbsolute(runtime)) throw new Error('Explicit absolute paths required');
for (const p of [root, path.join(root, 'bay-area-u15'), runtime, path.dirname(runtime)]) {
  if (fs.readdirSync(p).some(n => n === '.env' || n.startsWith('.env.') && !n.endsWith('.example'))) throw new Error('Environment file must be quarantined first');
}
const env = { PATH: process.env.PATH, LANG: 'en_US.UTF-8', NODE_ENV: 'production' };
for (const k of Object.keys(process.env)) delete process.env[k];
Object.assign(process.env, env);
process.chdir(runtime);
await import(path.join(root, 'scripts/recovery/local-network-only.mjs'));
const vite = await import(path.join(root, 'node_modules/vite/dist/node/index.js'));
const req = createRequire(path.join(root, 'package.json'));
const tw = req('tailwindcss/loadConfig')(path.join(root, 'tailwind.config.ts'));
tw.content = tw.content.map(p => path.join(root, p));
const local = {
  VITE_SUPABASE_URL: 'http://127.0.0.1:55421',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'LOCAL_BUILD_PLACEHOLDER_NOT_A_CREDENTIAL',
  VITE_CRICKET_API_BASE: '/cricket-api',
};
await vite.build({
  root, configFile: path.join(root, 'vite.config.ts'), envDir: runtime, mode: 'production',
  define: Object.fromEntries(Object.entries(local).map(([k, v]) => ['import.meta.env.' + k, JSON.stringify(v)])),
  build: { outDir: path.join(runtime, 'local-build-not-configured'), emptyOutDir: false },
  css: { postcss: { plugins: [req('tailwindcss')(tw), req('autoprefixer')()] } },
});
console.log('BUILD_ONLY_OK: local placeholder configuration, not a working application or deployable production bundle');
