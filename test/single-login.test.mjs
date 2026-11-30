import test from 'node:test';import assert from 'node:assert/strict';import {createAuth} from '../lib/auth.mjs';
test('new login revokes previous sessions, wrong password does not, and reason survives restart',async()=>{
 const records=new Map();const store={get:(k,id)=>records.get(k+id),list:k=>[...records].filter(([id])=>id.startsWith(k)).map(([,v])=>v),put:(k,v)=>(records.set(k+v.id,v),v),remove:(k,id)=>records.delete(k+id),transaction:fn=>fn()};let auth=createAuth(store);
 async function call(path,body,cookie=''){const req={method:body?'POST':'GET',headers:{cookie},socket:{remoteAddress:'test'}};let value,header;await auth.handle(req,{setHeader:(_k,v)=>header=v},'/api/auth/'+path,async()=>body,(_r,_s,v)=>value=v);return {value,cookie:header?.split(';')[0]};}
 const first=await call('setup',{username:'admin',password:'AdminPassword123!'});
 await assert.rejects(()=>call('login',{username:'admin',password:'wrong'}));assert.ok(auth.current({headers:{cookie:first.cookie}}));
 const second=await call('login',{username:'admin',password:'AdminPassword123!',remember:true});assert.equal(auth.current({headers:{cookie:first.cookie}}),null);assert.ok(auth.current({headers:{cookie:second.cookie}}));assert.equal((await call('session',null,first.cookie)).value.reason,'SESSION_REPLACED');
 auth=createAuth(store);assert.equal((await call('session',null,first.cookie)).value.reason,'SESSION_REPLACED');
 await call('logout',{},first.cookie).catch(()=>{});assert.ok(auth.current({headers:{cookie:second.cookie}}));
 const third=await call('login',{username:'admin',password:'AdminPassword123!'});assert.equal(auth.current({headers:{cookie:second.cookie}}),null);assert.ok(auth.current({headers:{cookie:third.cookie}}));assert.equal(store.list('authSessions').filter(s=>!s.replaced).length,1);
});
