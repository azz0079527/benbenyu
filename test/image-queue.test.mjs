import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createImageQueue,imageConcurrency} from '../lib/image-queue.mjs';
import {createAuth} from '../lib/auth.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
test('按用户共享生图与模特额度，跳过已满用户；重复唤醒无重复提交，失败释放名额',async()=>{
 const jobs=[['a1','a'],['a2','a'],['a3','a'],['b1','b'],['b2','b']].map(([key,userId])=>({key,userId,status:'queued'}));
 const limits={a:2,b:1},done=new Map(),calls=[],errors=[];
 const q=createImageQueue({list:()=>jobs.filter(j=>j.status==='queued'),limit:id=>limits[id],run:j=>{j.status='running';calls.push(j.key);return new Promise((resolve,reject)=>done.set(j.key,{resolve:()=>{j.status='succeeded';resolve();},reject:()=>{j.status='failed';reject(Error('mock'));}}));},onError:e=>errors.push(e.message),maxConcurrent:3});
 q.wake();q.wake();await tick();assert.deepEqual(calls,['a1','a2','b1']);
 limits.a=1;done.get('a1').resolve();await tick();assert.equal(calls.length,3);
 done.get('a2').reject();await tick();assert.deepEqual(calls,['a1','a2','b1','a3']);assert.deepEqual(errors,['mock']);
 limits.b=2;q.wake();await tick();assert.equal(calls.at(-1),'b2');
 for(const key of ['a3','b1','b2'])done.get(key).resolve();await tick();assert.equal(new Set(calls).size,5);
 assert.equal(imageConcurrency({}),1);assert.equal(imageConcurrency({imageConcurrency:99}),1);
});
test('后台并发设置校验权限和范围，普通用户无法自行提额，新用户不能从注册字段提额',async()=>{
 const records=new Map(),store={get:(k,id)=>records.get(k+':'+id),put:(k,v)=>(records.set(k+':'+v.id,v),v),list:k=>[...records.entries()].filter(([key])=>key.startsWith(k+':')).map(([,v])=>v),remove:(k,id)=>records.delete(k+':'+id),transaction:fn=>fn()};let wakes=0;
 const auth=createAuth(store,{onImageConcurrencyChange:()=>wakes++});
 async function call(p,values,cookie='',method='POST'){let status,data;const headers={};await auth.handle({method,headers:{cookie},socket:{remoteAddress:'test'}},{setHeader:(k,v)=>headers[k]=v},p,async()=>values,(_,s,v)=>{status=s;data=v});return {status,data,cookie:headers['Set-Cookie']?.split(';')[0]};}
 const admin=await call('/api/auth/setup',{username:'admin',password:'Test-password-938!'});
 const member=await call('/api/auth/users',{username:'member',password:'Test-password-938!',imageConcurrency:6},admin.cookie);const id=member.data.user.id;
 assert.equal(member.data.user.imageConcurrency,1);
 await call('/api/auth/users/'+id+'/concurrency',{imageConcurrency:3},admin.cookie);assert.equal(store.get('users',id).imageConcurrency,3);assert.equal(wakes,1);
 for(const n of [0,7,1.5,'2',null])await assert.rejects(call('/api/auth/users/'+id+'/concurrency',{imageConcurrency:n},admin.cookie),e=>e.status===400);
 const login=await call('/api/auth/login',{username:'member',password:'Test-password-938!'});
 await assert.rejects(call('/api/auth/users/'+id+'/concurrency',{imageConcurrency:6},login.cookie),e=>e.status===403);
 const staff=store.put('users',{id:'staff',role:'admin',adminRole:'finance'});store.put('authSessions',{id:(await import('node:crypto')).createHash('sha256').update('finance').digest('hex'),userId:staff.id,expiresAt:Date.now()+10000});
 await assert.rejects(call('/api/auth/users/'+id+'/concurrency',{imageConcurrency:2},'shelfie_session=finance'),e=>e.status===403);
 const users=(await call('/api/auth/users',undefined,admin.cookie,'GET')).data.users;assert.equal(users.find(u=>u.id===id).imageConcurrency,3);
});
