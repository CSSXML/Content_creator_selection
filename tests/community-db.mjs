// Isolated local PostgreSQL fixture only. No environment credentials or production access.
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
const result=spawnSync('C:/Program Files/PostgreSQL/16/bin/psql.exe',['-h','127.0.0.1','-p','55441','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input:readFileSync(new URL('./community.sql',import.meta.url),'utf8'),encoding:'utf8'})
if(result.status!==0)throw Error(result.stderr)
console.log('PASS: real PostgreSQL friendship consent, privacy, messaging, replay, pagination, disabled accounts and profile persistence.')
