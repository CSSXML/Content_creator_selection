import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
// Package only the reviewed incremental migration. Never run SQL during build.
const source = new URL('../migrations/001_runtime.sql', import.meta.url)
let sql
try { sql = (await readFile(source, 'utf8')).replace(/\r\n/g, '\n') }
catch (error) {
  if (error.code === 'ENOENT') throw new Error('Missing migrations/001_runtime.sql. Include this reviewed migration in the Git commit; do not upload admin.sql or .env.', { cause: error })
  throw error
}
// Include the idempotent baseline so both fresh and previously initialized databases can upgrade.
const upgrade = (await readFile(new URL('../migrations/002_environment_admin.sql', import.meta.url), 'utf8')).replace(/\r\n/g, '\n').replace(/^begin;\n/, '')
sql = sql.replace(/commit;\s*$/, '') + '\n' + upgrade
const checksum = createHash('sha256').update(sql).digest('hex')
await writeFile(new URL('../server/runtime-migration.generated.js', import.meta.url), '// Generated from migrations; do not edit.\nexport default '+JSON.stringify({id:'002_environment_admin',checksum,sql})+'\n')
