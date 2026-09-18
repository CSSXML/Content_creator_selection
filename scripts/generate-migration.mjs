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
const community=(await readFile(new URL('../migrations/003_member_community.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+community.replace(/^begin;\r?\n/,'')
const categoryLimit=(await readFile(new URL('../migrations/004_note_category_limit.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+categoryLimit.replace(/^begin;\n/,'')
const translations=(await readFile(new URL('../migrations/005_translations.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+translations.replace(/^begin;\n/,'')
const activity=(await readFile(new URL('../migrations/006_member_activity.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+activity.replace(/^begin;\n/,'')
const forum=(await readFile(new URL('../migrations/007_creator_forum.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+forum.replace(/^begin;\n/,'')
const roles=(await readFile(new URL('../migrations/008_creator_roles.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+roles.replace(/^begin;\n/,'')
const collaboration=(await readFile(new URL('../migrations/009_event_collaboration.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+collaboration.replace(/^begin;\n/,'')
const structure=(await readFile(new URL('../migrations/010_community_structure.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+structure.replace(/^begin;\n/,'')
const participation=(await readFile(new URL('../migrations/011_event_participation.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+participation.replace(/^begin;\n/,'')
const dealCommunity=(await readFile(new URL('../migrations/012_deal_community_context.sql',import.meta.url),'utf8')).replace(/\r\n/g,'\n')
sql=sql.replace(/commit;\s*$/,'')+'\n'+dealCommunity.replace(/^begin;\n/,'')
await writeFile(new URL('../public/mutilang.json',import.meta.url),await readFile(new URL('../mutilang.json',import.meta.url),'utf8'))
const checksum = createHash('sha256').update(sql).digest('hex')
await writeFile(new URL('../server/runtime-migration.generated.js', import.meta.url), '// Generated from migrations; do not edit.\nexport default '+JSON.stringify({id:'012_deal_community_context',checksum,sql})+'\n')
