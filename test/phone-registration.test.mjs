import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuth} from '../lib/auth.mjs';
test('phone verification registration sets password, prevents bypass, preserves login and uniqueness',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-11-26T16:00:00Z')});
 const data=new Map(),sent=[];
 let collisionId;
 let simulateCollision=false;
 const store={get(k,id){
  if(k==='users'&&simulateCollision&&/^20261127000000\d{4}$/.test(id)){
   simulateCollision=false;
   collisionId=id;
   return {id};
  }
  return data.get(k+':'+id);
 },list:k=>[...data].filter(([key])=>key.startsWith(k+':')).map(([,v])=>v),put:(k,v)=>(data.set(k+':'+v.id,v),v),remove:(k,id)=>data.delete(k+':'+id),transaction:fn=>fn()};
 const auth=createAuth(store,{otpOptions:{delivery:{ready:()=>true,send:async m=>sent.push(m)}}});
 async function call(path,body,cookie=''){let result,headers={};await auth.handle({method:'POST',headers:{cookie},socket:{remoteAddress:'test'}},{setHeader:(k,v)=>headers[k]=v},'/api/auth/'+path,async()=>body,(_r,status,value)=>result={status,...value});return {...result,cookie:headers['Set-Cookie']?.split(';')[0]};}
 const setup=await call('setup',{username:'admin',password:'AdminTest123!'});
 assert.match(setup.user.id,/^20261127000000\d{4}$/);
 const form={phone:'13800000000',password:'PhonePass12!',confirm:'PhonePass12!',role:'admin'};
 await assert.rejects(()=>call('register',form));await assert.rejects(()=>call('code/login',{}),e=>e.status===410);
 await call('code/send',{contact:form.phone});assert.equal(sent.length,1);
 await assert.rejects(()=>call('register',{...form,code:'000000'}));
 await assert.rejects(()=>call('register',{...form,code:sent[0].code,confirm:'wrong'}));
 await assert.rejects(()=>call('register',{...form,password:'a'.repeat(13),confirm:'a'.repeat(13),code:sent[0].code}),e=>e.status===400);
 await assert.rejects(()=>call('register',{...form,password:'a'.repeat(7),confirm:'a'.repeat(7),code:sent[0].code}),e=>e.status===400);
 simulateCollision=true;
 const registered=await call('register',{...form,code:sent[0].code});assert.equal(registered.status,201);assert.equal(registered.user.role,'user');assert.equal(registered.user.username,form.phone);assert.ok(registered.cookie);assert.equal(store.get('users',registered.user.id).verifiedPhone,'+8613800000000');assert.equal(registered.user.passwordHash,undefined);
 assert.match(registered.user.id,/^20261127000000\d{4}$/);
 assert.equal(registered.user.name,form.phone);
 assert.ok(collisionId);
 assert.notEqual(registered.user.id,collisionId);
 assert.notEqual(registered.user.id,setup.user.id);
 const profile=await call('profile',{name:'新昵称',bio:'',avatarUrl:'',avatarFrame:0},registered.cookie);
 assert.equal(profile.status,200);
 assert.equal(profile.user.name,'新昵称');
 const loggedIn=await call('login',{username:form.phone,password:form.password});
 assert.equal(loggedIn.user.id,registered.user.id);
 assert.equal(loggedIn.user.username,form.phone);
 assert.equal(loggedIn.user.name,'新昵称');
 assert.equal((await call('login',{username:'+86 13800000000',password:form.password})).user.id,registered.user.id);
 await assert.rejects(()=>call('register',{...form,code:sent[0].code}),e=>e.status===409);
 await assert.rejects(()=>call('login',{username:form.phone,password:'wrong'}),e=>e.status===401);
 await assert.rejects(()=>call('code/send',{contact:'user@example.com'}),e=>e.status===400);
 const admin=await call('login',{username:'admin',password:'AdminTest123!'});assert.equal(admin.user.role,'admin');
});
