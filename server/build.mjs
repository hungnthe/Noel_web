import { mkdir, readdir, readFile, copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

async function collect(directory, prefix = '') {
  const results = {};
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    const key = `${prefix}${entry.name}`;
    if (entry.isDirectory()) Object.assign(results, await collect(path, `${key}/`));
    else results[key] = (await readFile(path)).toString('base64');
  }
  return results;
}

await build({
  entryPoints: ['server/worker.mjs'],
  outfile: 'dist/server/index.js',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  plugins: [{ name: 'public-assets', setup(builder) {
    builder.onResolve({ filter: /^site:assets$/ }, () => ({ path: 'assets', namespace: 'site' }));
    builder.onLoad({ filter: /.*/, namespace: 'site' }, async () => ({ contents: `export default ${JSON.stringify(await collect('public'))}` }));
  } }],
});
await mkdir('dist/.openai', { recursive: true });
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
