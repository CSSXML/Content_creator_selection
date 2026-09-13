import {it,expect} from 'vitest'
import {check} from '../server/core.js'
it('returns an actionable conflict when the database enforces the category limit',()=>{
 try{check({error:{code:'23514',message:'NOTE_CATEGORY_LIMIT'}});throw Error('Expected rejection')}
 catch(e){expect(e.status).toBe(409);expect(e.message).toContain('最多只能新增兩項')}
})
