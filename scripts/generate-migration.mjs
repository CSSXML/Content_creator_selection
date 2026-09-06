import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
// Package only the reviewed incremental migration. Never run SQL during build.
const sql = (await readFile('migrations/001_runtime.sql', 'utf8')).replace(/\r\n/g, '\n')
const checksum = createHash('sha256').update(sql).digest('hex')
await writeFile('server/runtime-migration.generated.js', '// Generated from migrations/001_runtime.sql; do not edit.\nexport default '+JSON.stringify({id:'001_runtime',checksum,sql})+'\n')
