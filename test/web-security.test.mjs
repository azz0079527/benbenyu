import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {copyFile, mkdtemp, mkdir, readFile, readdir, rm} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createAuth} from '../lib/auth.mjs';
import {createWebSecurity} from '../lib/web-security.mjs';

const root=new URL('../',import.meta.url);
const publicHost='app.example.com',publicOrigin='https://'+publicHost;
const password='<TEST_PASSWORD>';
const testKey='<TEST_MODEL_KEY>',legacyKey='<LEGACY_TEST_MODEL_KEY>';

function launch(dir,overrides={}){
 const env={...process.env,PORT:'0',STUDIO_DATA_DIR:dir,NODE_ENV:'test',
  STUDIO_STORAGE_KEY:'',STUDIO_PUBLIC_URL:'',STUDIO_LISTEN_HOST:'',STUDIO_TRUST_PROXY:'',
  STUDIO_COOKIE_SECURE:'',STUDIO_ALLOW_BROWSER_KEY_ENTRY:'',ALLOW_MODEL_REQUESTS:'0',
  ALLOW_TEXT_REQUESTS:'0',AI_BASE_URL:'',AI_API_KEY:'',AI_TEXT_MODEL:'',AI_IMAGE_MODEL:'',
  AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:'',NODE_OPTIONS:'',...overrides};
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env,windowsHide:true});
 let stdout='',stderr='';
 child.stdout.on('data',chunk=>stdout+=chunk);
 child.stderr.on('data',chunk=>stderr+=chunk);
 const closed=once(child,'close');
 async function ready(){
  const signal=AbortSignal.timeout(10000);
  while(!signal.aborted){
   const match=stdout.match(/http:\/\/127\.0\.0\.1:(\d+)/);
   if(match)return Number(match[1]);
   if(child.exitCode!==null)throw new Error('服务启动失败：'+stderr);
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('启动超时');
 }
 async function stop(){if(child.exitCode===null)child.kill();await closed;}
 return {ready,stop,closed,stderr:()=>stderr};
}

function call(port,route,{body,headers={},cookie}={}){
 return new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:route,method:body?'POST':'GET',
   headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),...headers}},res=>{
   let raw='';
   res.setEncoding('utf8');
   res.on('data',chunk=>raw+=chunk);
   res.on('end',()=>{
    const session=res.headers['set-cookie']?.[0];
    resolve({status:res.statusCode,raw,data:JSON.parse(raw),session,cookie:session?.split(';')[0]});
   });
   res.on('error',reject);
  });
  req.on('error',reject);
  req.end(body?JSON.stringify(body):undefined);
 });
}

test('production startup requires a valid storage key',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-startup-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 for(const [overrides,message] of [
  [{NODE_ENV:'production'},/生产模式必须配置 STUDIO_STORAGE_KEY/],
  [{STUDIO_PUBLIC_URL:publicOrigin},/生产模式必须配置 STUDIO_STORAGE_KEY/],
  [{NODE_ENV:'production',STUDIO_STORAGE_KEY:'<INVALID_KEY>'},/STUDIO_STORAGE_KEY 必须为 32 字节/]
 ]){
  const app=launch(dir,overrides);
  assert.notEqual((await app.closed)[0],0);
  assert.match(app.stderr(),message);
 }
});

test('public host and origin, direct setup, secure cookies and trusted login limits',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-proxy-'));
 const app=launch(dir,{STUDIO_PUBLIC_URL:publicOrigin,STUDIO_TRUST_PROXY:'1',
  STUDIO_STORAGE_KEY:randomBytes(32).toString('base64'),AI_API_KEY:testKey});
 t.after(async()=>{await app.stop();await rm(dir,{recursive:true,force:true});});
 const port=await app.ready();
 const proxy={Host:publicHost,Origin:publicOrigin,'X-Forwarded-Proto':'https','X-Real-IP':'192.0.2.10'};
 const setup={username:'admin',password};
 assert.equal((await call(port,'/api/auth/session',{headers:proxy})).data.needsSetup,true);
 assert.equal((await call(port,'/api/auth/session',{headers:{...proxy,Host:'other.example.com'}})).status,403);
 assert.equal((await call(port,'/api/auth/session',{headers:{...proxy,Origin:'http://'+publicHost}})).status,403);
 assert.equal((await call(port,'/api/auth/setup',{body:setup,headers:proxy})).status,403);
 assert.equal((await call(port,'/api/auth/setup',{body:setup,headers:{Host:publicHost}})).status,403);
 assert.equal((await call(port,'/api/auth/setup',{body:setup,headers:{'X-Real-IP':'192.0.2.10'}})).status,403);
 assert.equal((await call(port,'/api/auth/setup',{body:setup,headers:{'X-Real-IP':'127.0.0.1','X-Forwarded-Proto':'https'}})).status,403);
 const local=await call(port,'/api/auth/setup',{body:setup});
 assert.equal(local.status,201);
 assert.doesNotMatch(local.session,/\bSecure\b/);
 assert.equal((await call(port,'/api/auth/session',{headers:proxy})).data.needsSetup,false);
 assert.equal((await call(port,'/api/auth/setup',{body:setup,headers:proxy})).status,409);
 const login=await call(port,'/api/auth/login',{body:setup,headers:proxy});
 assert.match(login.session,/HttpOnly; SameSite=Strict; Secure/);
 assert.equal(login.raw.includes(login.cookie.split('=')[1]),false);
 const logout=await call(port,'/api/auth/logout',{body:{},cookie:login.cookie,headers:proxy});
 assert.match(logout.session,/HttpOnly; SameSite=Strict; Secure.*Max-Age=0/);

 const headers={...proxy,'X-Real-IP':'','X-Forwarded-For':'198.51.100.9, 192.0.2.10'};
 for(let i=0;i<10;i++)assert.equal((await call(port,'/api/auth/login',{body:{...setup,password:'<WRONG_PASSWORD>'},
  headers:{...headers,'X-Forwarded-For':'198.51.100.'+(20+i)+', 192.0.2.10'}})).status,401);
 assert.equal((await call(port,'/api/auth/login',{body:setup,headers})).status,429);
 assert.equal((await call(port,'/api/auth/login',{body:setup,headers:{...proxy,'X-Real-IP':'192.0.2.11'}})).status,200);
});

test('model keys are blocked, encrypted, migrated, backed up and used after restart',async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-storage-'));
 let app,port,providerAuthenticated=false;
 const mock=http.createServer((req,res)=>{
  providerAuthenticated=req.headers.authorization==='Bearer '+testKey;
  req.resume();
  res.setHeader('content-type','application/json');
  res.end(JSON.stringify({choices:[{message:{content:'red'}}]}));
 });
 await new Promise(resolve=>mock.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{await app?.stop();await new Promise(resolve=>mock.close(resolve));await rm(dir,{recursive:true,force:true});});
 const data=path.join(dir,'data'),dbPath=path.join(data,'studio.sqlite');
 const storageKey=randomBytes(32).toString('base64');
 const model={type:'text',model:'test-vision',enabled:true,baseUrl:'http://127.0.0.1:'+mock.address().port+'/v1'};
 async function start(overrides){app=launch(data,overrides);port=await app.ready();}
 const setup={username:'admin',password};
 await start({STUDIO_COOKIE_SECURE:'1'});
 const admin=await call(port,'/api/auth/setup',{body:setup});
 assert.equal(admin.status,201);
 assert.match(admin.session,/HttpOnly; SameSite=Strict; Secure/);
 assert.equal((await call(port,'/api/auth/session',{headers:{Host:publicHost}})).status,403);
 assert.equal((await call(port,'/api/auth/session',{headers:{Origin:publicOrigin}})).status,403);
 const send=(route,body,cookie=admin.cookie)=>call(port,route,{body,cookie});

 for(let i=0;i<11;i++){
  const reply=await call(port,'/api/auth/login',{body:{...setup,password:'<WRONG_PASSWORD>'},
   headers:{'X-Forwarded-For':'192.0.2.'+(10+i),'X-Real-IP':'198.51.100.'+(10+i)}});
  assert.equal(reply.status,i===10?429:401);
 }
 assert.equal((await send('/api/settings')).data.keyEntryAllowed,false);
 assert.equal((await send('/api/settings',{apiKey:testKey})).status,400);
 assert.equal((await send('/api/settings/models',{...model,apiKey:testKey})).status,400);
 assert.equal((await send('/api/settings',{textModel:model.model})).status,200);
 assert.equal((await readFile(dbPath)).includes(testKey),false);
 assert.equal((await readFile(dbPath+'-wal')).includes(testKey),false);
 await app.stop();

 const oldDb=new DatabaseSync(dbPath);
 oldDb.prepare('UPDATE records SET body=? WHERE kind=? AND id=?').run(
  JSON.stringify({id:'provider',apiKey:legacyKey}), 'settings','provider');
 oldDb.close();
 assert.equal((await readFile(dbPath)).includes(legacyKey),true);

 await start({STUDIO_STORAGE_KEY:storageKey,ALLOW_TEXT_REQUESTS:'1'});
 const migrated=await call(port,'/api/settings',{cookie:admin.cookie});
 assert.equal(migrated.data.hasKey,true);
 assert.equal(migrated.data.keyEntryAllowed,true);
 assert.equal(migrated.raw.includes(legacyKey),false);
 assert.equal((await readFile(dbPath)).includes(legacyKey),false);
 assert.equal((await readFile(dbPath+'-wal')).includes(legacyKey),false);
 const saved=await send('/api/settings/models',{...model,apiKey:testKey});
 assert.equal(saved.status,200);
 assert.equal(saved.raw.includes(testKey),false);
 const modelId=saved.data.models.find(item=>item.model===model.model).id;

 const scripts=path.join(dir,'scripts');
 await mkdir(scripts);
 await copyFile(new URL('scripts/backup-data.mjs',root),path.join(scripts,'backup-data.mjs'));
 const backup=spawn(process.execPath,[path.join(scripts,'backup-data.mjs')],{env:{...process.env,STUDIO_DATA_DIR:data,NODE_OPTIONS:''},stdio:'ignore'});
 assert.equal((await once(backup,'close'))[0],0);
 const backupRoot=path.join(dir,'backups');
 const [snapshot]=await readdir(backupRoot);
 for(const file of [dbPath,dbPath+'-wal',path.join(backupRoot,snapshot,'studio.sqlite')]){
  const bytes=await readFile(file);
  assert.equal(bytes.includes(testKey)||bytes.includes(legacyKey),false);
 }
 await app.stop();

 await start({STUDIO_PUBLIC_URL:publicOrigin,STUDIO_STORAGE_KEY:storageKey,ALLOW_TEXT_REQUESTS:'1'});
 assert.equal((await send('/api/settings')).data.keyEntryAllowed,false);
 for(const flag of ['clearapiKey','clearimageApiKey','clearKey']){
  assert.equal((await send('/api/settings',{[flag]:true})).status,403);
  assert.equal((await send('/api/settings/models',{id:modelId,[flag]:true})).status,403);
 }
 assert.equal((await send('/api/settings',{apiKey:testKey,clearapiKey:true})).status,403);
 assert.equal((await send('/api/settings',{apiKey:''})).status,403);
 assert.equal((await send('/api/settings/models',{id:modelId,apiKey:testKey,clearKey:true})).status,403);
 assert.equal((await send('/api/settings/models',{id:modelId,enabled:true})).status,200);
 const tested=await send('/api/settings/models/test',{id:modelId});
 assert.equal(tested.data.status,'success');
 assert.equal(providerAuthenticated,true);
 await send('/api/auth/users',{username:'member',password});
 const member=await send('/api/auth/login',{username:'member',password},'');
 assert.equal((await send('/api/settings',{apiKey:testKey},member.cookie)).status,403);
 assert.equal((await call(port,'/api/settings',{cookie:member.cookie})).status,403);
 for(const [route,cookie] of [['/api/settings',admin.cookie],['/api/state',admin.cookie],['/api/state',member.cookie]]){
  const reply=await call(port,route,{cookie});
  assert.equal(reply.status,200);
  assert.equal(reply.raw.includes(testKey)||reply.raw.includes(legacyKey),false);
 }
 await app.stop();

 await start({NODE_ENV:'production',STUDIO_STORAGE_KEY:storageKey,STUDIO_ALLOW_BROWSER_KEY_ENTRY:'1'});
 assert.equal((await send('/api/settings')).data.keyEntryAllowed,true);
 assert.equal((await send('/api/settings',{imageApiKey:testKey})).status,200);
 assert.equal((await send('/api/settings',{clearapiKey:true,clearimageApiKey:true})).status,200);
 const cleared=await send('/api/settings/models',{id:modelId,clearKey:true});
 assert.equal(cleared.status,200);
 assert.equal(cleared.data.models.find(item=>item.id===modelId).hasKey,false);
});

test('OTP limits use the same trusted address and cookies use request HTTPS',async()=>{
 const data=new Map(),sent=[];
 const store={
  get:(kind,id)=>data.get(kind+':'+id),
  list:kind=>[...data].filter(([key])=>key.startsWith(kind+':')).map(([,value])=>value),
  put:(kind,value)=>(data.set(kind+':'+value.id,value),value),
  remove:(kind,id)=>data.delete(kind+':'+id),
  transaction:fn=>fn()
 };
 const auth=createAuth(store,{...createWebSecurity({STUDIO_TRUST_PROXY:'1'}),
  otpOptions:{delivery:{ready:()=>true,send:async message=>sent.push(message)}}});
 async function request(route,body,{headers={},encrypted=false,remoteAddress='127.0.0.1'}={}){
  const req={method:'POST',headers,socket:{encrypted,remoteAddress}};
  let reply,session;
  await auth.handle(req,{setHeader:(_key,value)=>session=value},'/api/auth/'+route,async()=>body,
   (_res,status,data)=>reply={status,data});
  return {...reply,session};
 }
 const setup=await request('setup',{username:'admin',password},{encrypted:true});
 assert.match(setup.session,/HttpOnly; SameSite=Strict; Secure/);
 for(let i=0;i<10;i++)await request('code/send',{contact:'138000000'+String(i).padStart(2,'0')},
  {headers:{'x-real-ip':'192.0.2.30'}});
 const phone='13800000010';
 await assert.rejects(()=>request('code/send',{contact:phone},{headers:{'x-real-ip':'192.0.2.30'}}),{status:429});
 const headers={'x-real-ip':'192.0.2.31','x-forwarded-proto':'https'};
 await request('code/send',{contact:phone},{headers});
 const register=await request('register',{phone,password:'<TEST_PASS>',confirm:'<TEST_PASS>',code:sent.at(-1).code},{headers});
 assert.match(register.session,/HttpOnly; SameSite=Strict; Secure/);
 assert.equal(Object.hasOwn(register.data,'token'),false);
 const external=await request('login',{username:'admin',password},{headers,remoteAddress:'192.0.2.50'});
 assert.doesNotMatch(external.session,/\bSecure\b/);
});

