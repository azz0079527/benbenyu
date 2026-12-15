import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {createThumbnailCache} from '../lib/list-thumbnail.mjs';
import {deleteTask} from '../lib/task-delete.mjs';
import {openStore} from '../lib/store.mjs';

const item=n=>({id:String(n),contentHash:createHash('sha256').update(String(n)).digest('hex')});
async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'thumbnail-test-'));
 const file=join(dir,'list-thumbnails.sqlite');
 let cache;
 t.after(async()=>{cache?.close();await rm(dir,{recursive:true,force:true});});
 return {dir,file,open(options){cache?.close();return cache=createThumbnailCache(dir,options);}};
}

test('重启后复用相同内容的 WebP，保持 640 像素、质量与方向处理',async t=>{
 const {dir,open}=await fixture(t);
 const diskPath=join(dir,'example.jpg');
 const source=await sharp({create:{width:1000,height:500,channels:3,background:'blue'}}).withMetadata({orientation:6}).jpeg().toBuffer();
 await writeFile(diskPath,source);
 const asset={...item(source),diskPath};
 const actual=await open().load(asset);
 const expected=await sharp(source).rotate().resize({width:640,height:640,fit:'inside',withoutEnlargement:true}).webp({quality:85,effort:2}).toBuffer();
 assert.deepEqual(actual,expected);
 const {width,height,format}=await sharp(actual).metadata();
 assert.deepEqual([width,height,format],[320,640,'webp']);
 const second=open({render:()=>assert.fail('不应重复生成')});
 assert.deepEqual(await second.load({...asset,id:'another'}),expected);
});

test('并发合并，内存腾出后读磁盘，按容量淘汰，损坏与过期记录重建',async t=>{
 const {open,file}=await fixture(t);
 let renders=0;
 const options={memoryLimit:0,diskLimit:8,render:async a=>{renders++;return Buffer.alloc(4,Number(a.id));}};
 let cache=open(options);
 await Promise.all(Array.from({length:8},()=>cache.load(item(1))));
 await cache.load(item(1));assert.equal(renders,1);
 await cache.load(item(2));await cache.load(item(3));
 cache=open(options);
 await cache.load(item(2));await cache.load(item(3));assert.equal(renders,3);
 const db=new DatabaseSync(file);
 try{
  assert.equal(db.prepare('SELECT sum(size) AS used FROM previews').get().used,8);
  db.exec("UPDATE previews SET data=x'01010101' WHERE rowid=(SELECT min(rowid) FROM previews)");
  db.exec('UPDATE previews SET touched=0 WHERE rowid=(SELECT max(rowid) FROM previews)');
 }finally{db.close();}
 await cache.load(item(2));await cache.load(item(3));assert.equal(renders,5);
 await cache.load(item(1));assert.equal(renders,6);
});

test('删除时取消未完成的缓存写入，失败后能重试，无哈希不跨重启复用',async t=>{
 const {open}=await fixture(t);
 let finish;
 const cache=open({render:()=>new Promise(resolve=>{finish=resolve;})});
 const first=cache.load(item(1));
 await Promise.resolve();
 cache.remove(item(1));finish(Buffer.from('old'));await first;
 let attempts=0;
 const next=open({render:()=>{if(++attempts===1)throw Error('retry');return Buffer.from('new');}});
 await assert.rejects(next.load(item(1)),/retry/);
 assert.equal((await next.load(item(1))).toString(),'new');
 await next.load({diskPath:'legacy'});await next.load({diskPath:'legacy'});
 assert.equal(attempts,4);
});

test('磁盘文件不可用时保留内存命中和正常预览',async t=>{
 const {open,file}=await fixture(t);
 await writeFile(file,'invalid cache file');
 let calls=0;
 const cache=open({render:()=>Buffer.from(String(++calls))});
 assert.deepEqual(await cache.load(item(1)),await cache.load(item(1)));
 assert.equal(calls,1);
});

test('删除生成任务后清除两层缓存，同时保留仍被引用的素材',async t=>{
 const {open,dir}=await fixture(t);
 const store=openStore(dir);

 let count=0;
 const opts={render:()=>Buffer.from(String(++count))},cache=open(opts);
 try{
  store.put('batches',{id:'b'});
  store.put('projects',{id:'p',assetIds:['2']});
  for(const n of [1,2]){
   store.put('assets',{...item(n),source:'ai'});
   store.put('jobs',{id:'job'+n,batchId:'b',status:'succeeded',resultId:String(n)});
   await cache.load(item(n));
  }
  deleteTask(store,'batches','b',cache.remove);
  assert.equal(store.get('assets','1').deleted,true);
  assert.ok(!store.get('assets','2').deleted);
  const next=open(opts);
  await next.load(item(2));assert.equal(count,2);
  await next.load(item(1));assert.equal(count,3);
 }finally{store.close();}
});


test('真实服务重启后仍须鉴权，禁止跨账号读取，原图下载不变，删除后清理磁盘',async t=>{
 const {dir,file}=await fixture(t);
 const {spawn}=await import('node:child_process');
 const {once}=await import('node:events');
 const {setTimeout:delay}=await import('node:timers/promises');
 const {randomUUID}=await import('node:crypto');
 async function start(){
  const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,
   env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,STUDIO_LISTEN_HOST:'127.0.0.1',ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'}});
  const closed=once(child,'close');
  let log='';
  child.stdout.on('data',b=>log+=b);
  const stop=async()=>{child.kill();await closed;};
  for(let i=0;i<200;i++){
   const base=log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
   if(base)return {base,stop};
   await delay(50);
  }
  await stop();assert.fail('server startup');
 }
 const password=randomUUID()+'aA1!',admin={username:'cache-admin',password},member={username:'cache-member',password};
 let server=await start();
 const request=(path,cookie,data,method=data?'POST':'GET')=>fetch(server.base+path,{method,
  headers:{...(cookie?{cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
 const login=async(user,action='login')=>{
  const response=await request('/api/auth/'+action,null,user);
  assert.ok(response.ok,String(response.status));
  return response.headers.get('set-cookie').split(';')[0];
 };
 const rows=()=>{
  const db=new DatabaseSync(file,{readOnly:true});
  try{return db.prepare('SELECT count(*) AS n FROM previews').get().n;}finally{db.close();}
 };
 try{
  let cookie=await login(admin,'setup');
  assert.equal((await request('/api/auth/users',cookie,member)).status,201);
  const original=await sharp({create:{width:780,height:700,channels:3,background:'red'}}).png().toBuffer();
  const photo=await (await request('/api/assets',cookie,{name:'thumb.png',data:'data:image/png;base64,'+original.toString('base64')})).json();
  const path=photo.url+'?thumb';
  const preview=await request(path,cookie);
  assert.equal(preview.headers.get('content-type'),'image/webp');
  const bytes=Buffer.from(await preview.arrayBuffer());
  assert.equal(rows(),1);
  await server.stop();server=await start();
  assert.equal((await request(path)).status,401);
  assert.equal((await request(path,await login(member))).status,404);
  cookie=await login(admin);
  assert.deepEqual(Buffer.from(await (await request(path,cookie)).arrayBuffer()),bytes);
  for(const suffix of ['','?download','?thumb&download'])
   assert.deepEqual(Buffer.from(await (await request(photo.url+suffix,cookie)).arrayBuffer()),original);
  assert.equal((await request('/api/assets/'+photo.id,cookie,{deleted:true},'PATCH')).status,200);
  assert.equal(rows(),0);
  assert.equal((await request(path,cookie)).status,404);
 }finally{await server.stop();}
});
