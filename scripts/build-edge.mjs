import { readFile } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { build } from 'esbuild';

const builtins = new Set(builtinModules);

await build({
  entryPoints: { workspace: 'server/edgeWorkspace.ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  outdir: 'supabase/functions/copilot-workspace',
  entryNames: '[name].generated',
  outExtension: { '.js': '.mjs' },
  plugins: [{
    name: 'deno-dependencies',
    setup(builder) {
      builder.onResolve({ filter: /^[^./]/ }, async ({ path, kind }) => {
        if (kind === 'entry-point') return;
        if (path.startsWith('node:')) return { path, external: true };
        if (builtins.has(path)) return { path: `node:${path}`, external: true };
        const segments = path.split('/');
        const name = segments.splice(0, path.startsWith('@') ? 2 : 1).join('/');
        const { version } = JSON.parse(await readFile(`node_modules/${name}/package.json`, 'utf8'));
        const suffix = segments.length ? `/${segments.join('/')}` : '';
        return { path: `npm:${name}@${version}${suffix}`, external: true };
      });
    },
  }],
});
