import test from 'node:test';
import assert from 'node:assert/strict';
import {AsyncLocalStorage} from 'node:async_hooks';
import {createManagement} from '../lib/management.mjs';
test('签到按北京时间每天发放30积分，重复与并发请求不多发，跨日、重启和账号隔离正确',async()=>{
 const records=new Map();
 const raw={get:(k,id)=>structuredClone(records.get(k+':'+id)||null),list:k=>[...records].filter(([key])=>key.startsWith(k+':')).map(([,v])=>structuredClone(v)),put:(k,v)=>{records.set(k+':'+v.id,structuredClone(v));return v;},transaction:fn=>{const snapshot=structuredClone(records);try{return fn();}catch(e){records.clear();for(const [k,v]of snapshot)records.set(k,v);throw e;}}};
 let now=new Date('2026-11-13T15:59:59Z');
 const create=()=>createManagement(raw,new AsyncLocalStorage(),()=>({}),{clock:()=>now});
 let management=create();
 async function call(method,user='one',body={amount:99999}){let result;const handled=await management.handle({method,url:method==='GET'?'/api/account/summary':'/api/account/checkin',actor:user?{id:user,role:'user'}:null},{},async()=>body,(_,code,data)=>{assert.equal(code,200);result=data;});assert.equal(handled,true);return result;}
 await assert.rejects(call('POST',null),e=>e.status===401);
 assert.equal((await call('GET')).checkin.checkedIn,false);
 const first=await call('POST');assert.equal(first.awarded,30);assert.equal(first.wallet.balance,30);assert.equal(first.checkin.day,'2026-11-13');
 const retries=await Promise.all(Array.from({length:12},()=>call('POST')));assert.ok(retries.every(r=>r.awarded===0&&r.wallet.balance===30));
 assert.equal(raw.list('pointLedger').length,1);assert.equal(raw.list('pointLots')[0].remaining,30);
 management=create();assert.equal((await call('POST')).awarded,0);assert.equal((await call('GET')).checkin.checkedIn,true);
 assert.equal((await call('POST','two')).wallet.balance,30);
 now=new Date('2026-11-13T16:00:00Z');assert.equal((await call('GET')).checkin.checkedIn,false);
 const next=await call('POST');assert.equal(next.awarded,30);assert.equal(next.wallet.balance,60);assert.equal(next.checkin.day,'2026-11-14');
 assert.equal((await call('GET','two')).wallet.balance,30);
});
