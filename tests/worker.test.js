import {it,expect} from 'vitest'
import worker from '../server/index.js'
const ctx={waitUntil(){}}
it('health never returns any environment values',async()=>{const r=await worker.fetch(new Request('https://counter.test/api/health'),{SUPABASE_SECRET_KEY:'sensitive'},ctx);expect(await r.json()).toEqual({ok:true,configured:false})})
it('rejects cross-origin writes before touching the database',async()=>{const r=await worker.fetch(new Request('https://counter.test/api/auth/login',{method:'POST',headers:{Origin:'https://evil.test'}}),{},ctx);expect(r.status).toBe(403)})
it('fails closed when configuration is missing',async()=>{const r=await worker.fetch(new Request('https://counter.test/api/state'),{},ctx);expect(r.status).toBe(503);expect(r.headers.get('cache-control')).toBe('no-store')})
it('does not bootstrap any database when serving static files',async()=>{let called=false;const r=await worker.fetch(new Request('https://counter.test/'),{ASSETS:{fetch:async()=>{called=true;return new Response('assets')}}},ctx);expect(await r.text()).toBe('assets');expect(called).toBe(true)})
