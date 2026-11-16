import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {anyeditDefaults,anyeditFields,anyeditBatch} from '../lib/anyedit.mjs';
const lookup=id=>['original','reference'].includes(id)?{id,mime:'image/png'}:null;
test('改图校验原图与参考图，限制数量、输入与尺寸，批次保留独立快照',()=>{
 const p={id:'p',name:'改图',kind:'anyedit',mode:'demo',assetIds:['original','reference'],anyedit:{...anyeditDefaults(),prompt:'将背景换成浅灰色',sourceId:'original',referenceId:'reference',quantity:2}};
 Object.assign(p,anyeditFields(p,{},lookup));const out=anyeditBatch(p,{},'r');
 assert.equal(out.jobs.length,2);assert.deepEqual(out.jobs[0].assetIds,['original','reference']);assert.match(out.jobs[0].prompt,/第一张原图/);assert.match(out.jobs[0].prompt,/第二张图片仅/);
 p.anyedit.prompt='修改后';assert.equal(out.batch.snapshot.anyedit.prompt,'将背景换成浅灰色');assert.equal(out.jobs[0].task.prompt,'将背景换成浅灰色');
 for(const patch of [{prompt:'字'.repeat(2001)},{sourceId:'missing'},{referenceId:'original'},{quantity:3},{width:0},{sizeMode:'bad'}])assert.throws(()=>anyeditFields({...p,anyedit:{...p.anyedit,...patch}},{},lookup));
 assert.throws(()=>anyeditBatch({...p,anyedit:{...p.anyedit,sourceId:''}},{},'r'),/原图/);
 assert.throws(()=>anyeditBatch({...p,anyedit:{...p.anyedit,prompt:' '}},{},'r'),/修改要求/);
 assert.throws(()=>anyeditBatch({...p,mode:'live'},{},'r'),/模型/);
});
test('改图 HTTP：保存、去重、并发防护、演示队列、回填和打包下载',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'shelfie-anyedit-'));
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.once('error',reject);});
 const api=async(url,method='GET',body,status=200)=>{const r=await fetch(base+url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=';
 const a=await api('/api/assets','POST',{name:'test.png',data:image},201);
 let p=await api('/api/projects','POST',{kind:'anyedit',name:'改图流程验证',mode:'demo',assetIds:[],anyedit:anyeditDefaults()},201);assert.equal(p.kind,'anyedit');
 await api(`/api/projects/${p.id}/anyedit-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:p.updatedAt},400);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,assetIds:[a.id],anyedit:{...p.anyedit,sourceId:a.id,prompt:'保留主体，替换浅灰背景',quantity:2}});
 await api(`/api/projects/${p.id}/anyedit-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:'stale'},409);
 const requestId=crypto.randomUUID(),q=await api(`/api/projects/${p.id}/anyedit-generate`,'POST',{requestId,updatedAt:p.updatedAt},202);
 assert.equal(q.jobs.length,2);const duplicate=await api(`/api/projects/${p.id}/anyedit-generate`,'POST',{requestId,updatedAt:'stale'});assert.equal(duplicate.batchId,q.batchId);
 await api(`/api/projects/${p.id}/anyedit-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:p.updatedAt},409);
 let state;for(let i=0;i<100;i++){state=await api('/api/state');if(state.jobs.length===2&&state.jobs.every(j=>j.status==='succeeded'))break;await new Promise(r=>setTimeout(r,30));}
 assert.equal(state.jobs.length,2);assert.ok(state.jobs.every(j=>j.status==='succeeded'&&j.mode==='demo'));
 const restored=await api(`/api/batches/${q.batchId}/restore`,'POST',{},201);assert.equal(restored.kind,'anyedit');assert.deepEqual(restored.anyedit,p.anyedit);assert.notEqual(restored.id,p.id);
 const zip=await fetch(base+`/api/batches/${q.batchId}/export`);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
 await api(`/api/projects/${p.id}/generate`,'POST',{},400);
 for(const url of ['/anyedit.js','/anyedit.css'])assert.equal((await fetch(base+url)).status,200);
 }finally{if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-anyedit-'));await rm(dir,{recursive:true,force:true});}
});
