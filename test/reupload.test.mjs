import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {galleryFields,presetPlan,normalizeTask,reconcileRemovedReferences} from '../lib/gallery.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
async function harness(multiSku=false){
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const handlers={};let renders=0,uploads=0;
 const bytes=new Uint8Array([1,2,3]);const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const b={id:'p',kind:'sets',product:'已完成帮写的杯',brief:'已保存简报',assetIds:['a'],ratio:'1:1',mainCount:1,detailCount:3,multiSku,skus:multiSku?[{id:'s',name:'杯',assetIds:['a']}]:[]};
 const p={...b,...galleryFields(b,{},config),analysisSource:'ai'};Object.assign(p,presetPlan(p,config));
 const assets=[{id:'a',source:'upload',contentHash:hash}];
 const context=vm.createContext({document:{addEventListener(type,fn){(handlers[type]??=[]).push(fn)}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,console,structuredClone,crypto:webcrypto,Uint8Array,
  FileReader:class {readAsDataURL(){this.result='data:image/png;base64,AQID';this.onload();}}});
 vm.runInContext(source,context);context.fixture={p,assets};
 vm.runInContext('draft=fixture.p;state={assets:fixture.assets};render=()=>{};markDirty=()=>{};toast=()=>{};',context);
 context.render=()=>{renders++};context.api=async()=>{uploads++;return {id:'new',source:'upload'}};
 context.save=async()=>{for(const [i,c] of p.cards.entries())normalizeTask(c,i,p,config)};
 const file={name:'杯.png',type:'image/png',size:3,arrayBuffer:async()=>bytes.buffer};
 return {context,p,handlers,file,get uploads(){return uploads},get renders(){return renders}};
}
test('完成帮写与策划后删掉全部图片，再次选择同文件或新文件都能上传保存',async()=>{
 for(const multi of [false,true]){
  const h=await harness(multi);h.context.removed='a';
  vm.runInContext('detachProductReference(draft,removed)',h.context);
  assert.equal(h.p.assetIds.length,0);assert.ok(h.p.cards.every(c=>!c.referenceAssetIds.length&&c.referenceNeedsReview));assert.equal(h.p.brief,'已保存简报');
  if(multi)assert.equal(h.p.skus[0].assetIds.length,0);
  h.context.files=[h.file];await vm.runInContext('upload(files)',h.context);
  assert.deepEqual([...h.p.assetIds],['a']);assert.equal(h.uploads,0);assert.equal(h.renders,1);
  vm.runInContext('detachProductReference(draft,removed)',h.context);
  h.context.files=[{...h.file,arrayBuffer:async()=>new Uint8Array([4,5,6]).buffer}];await vm.runInContext('upload(files)',h.context);
  assert.deepEqual([...h.p.assetIds],['new']);assert.equal(h.uploads,1);assert.equal(h.renders,2);
 }
});
test('文件选择失败后清空输入值、恢复显示，支持再次选择相同文件',async()=>{
 const h=await harness();h.context.upload=async()=>{throw Error('保存失败')};
 const input={id:'upload',files:[h.file],value:'C:/杯.png',hasAttribute:()=>false,dataset:{}};
 for(const fn of h.handlers.change)fn({target:input});await new Promise(r=>setImmediate(r));
 assert.equal(input.value,'');assert.equal(h.renders,1);
});
test('保存只清理本企划已移除引用，未知引用仍拒绝',()=>{
 const old={assetIds:['a'],cards:[{id:'c',referenceAssetIds:['a']}]};
 const b={kind:'sets',assetIds:[],cards:old.cards};const fixed=reconcileRemovedReferences(b,old);
 assert.deepEqual(fixed.cards[0].referenceAssetIds,[]);assert.equal(fixed.cards[0].referenceNeedsReview,true);assert.deepEqual(old.cards[0].referenceAssetIds,['a']);
 const unknown=reconcileRemovedReferences({...b,cards:[{id:'c',referenceAssetIds:['unknown']}]},old);assert.deepEqual(unknown.cards[0].referenceAssetIds,['unknown']);
});
test('HTTP删除图片后保存与重新上传不再被旧策划引用拦截，历史批次不变',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'reupload-'));let child;
 try{
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  async function api(route,method='GET',body,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;}
  const image=await api('/api/assets','POST',{name:'杯.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='},201);
  for(const multiSku of [false,true]){
   let p=await api('/api/projects','POST',{kind:'sets',product:'杯',assetIds:[image.id],ratio:'1:1',mainCount:1,detailCount:3,textMode:'demo',mode:'demo',executionMode:'confirm',multiSku,skus:multiSku?[{id:'s',name:'杯',assetIds:[image.id]}]:[]},201);
   p=await api(`/api/projects/${p.id}/plan`,'POST',{});await api(`/api/projects/${p.id}/generate`,'POST',{},202);
   let settled=false;
   for(let i=0;i<150;i++){const state=await api('/api/state');if(!state.jobs.some(j=>j.projectId===p.id&&['queued','running'].includes(j.status))){settled=true;break;}await new Promise(r=>setTimeout(r,40));}
   assert.ok(settled,'演示任务应在限定时间内完成');
   const batches=(await api('/api/state')).batches.filter(b=>b.projectId===p.id);assert.equal(batches.length,1);
   const removed=await api(`/api/projects/${p.id}`,'PUT',{...p,assetIds:[]});assert.ok(removed.cards.every(c=>c.referenceNeedsReview&&!c.referenceAssetIds.length));
   p=await api(`/api/projects/${p.id}`,'PUT',{...removed,assetIds:[image.id]});assert.deepEqual(p.assetIds,[image.id]);
   await api(`/api/projects/${p.id}/generate`,'POST',{},400);
   const after=(await api('/api/state')).batches.find(b=>b.id===batches[0].id);assert.deepEqual(after.snapshot.assetIds,[image.id]);
  }
 }finally{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}await rm(dir,{recursive:true,force:true});}
});
