import { build } from 'esbuild'
import { writeFile } from 'node:fs/promises'
// Only bundle code. Never load .env, connect to a database, seed or run SQL here.
await build({ entryPoints: ['server/index.js'], outfile: 'dist/_worker.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true })
await writeFile('dist/_routes.json', JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }))
