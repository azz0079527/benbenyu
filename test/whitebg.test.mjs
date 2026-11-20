import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {whitebgDefaults,whitebgFields,whitebgBatch} from '../lib/whitebg.mjs';
const lookup=id=>typeof id==='string'&&/^a\d+$/.test(id)?{id,mime:'image/png'}:null;
const project=patch=>({id:'p',name:'白底图',kind:'whitebg',mode:'demo',whitebg:{...whitebgDefaults(),sourceIds:['a1'],sourceSizes:{a1:{width:800,height:1200}},...patch}});
test('白底图固定操作、独立原图、批量与尺寸校验',()=>{
 const p=project({uploadMode:'batch',sourceIds:['a1','a2'],sizeMode:'source',sourceSizes:{a1:{width:800,height:1200},a2:{width:1600,height:800}},quantity:2});
 Object.assign(p,whitebgFields(p,{},lookup));const out=whitebgBatch(p,{},'r');
 assert.equal(out.jobs.length,4);assert.deepEqual(out.jobs.map(j=>j.assetIds),[['a1'],['a1'],['a2'],['a2']]);assert.equal(out.jobs[0].size,'680x1024');assert.equal(out.jobs[2].size,'1024x512');assert.ok(out.jobs.every(j=>j.whitebg&&j.title==='一键白底图'&&j.prompt.includes('RGB(255,255,255)')&&j.prompt.includes('包装文字')));
 p.whitebg.sourceIds=[];assert.equal(out.batch.snapshot.whitebg.sourceIds.length,2);
 for(const patch of [{sourceIds:['missing']},{sourceIds:['a1','a1']},{sourceIds:['a1','a2']},{quantity:5},{quantity:1.5},{width:0},{resolution:'8K'},{uploadMode:'bad'},{sourceSizes:{a1:{width:0,height:3}}},{uploadMode:'batch',sourceIds:Array.from({length:25},(_,i)=>'a'+i)}])assert.throws(()=>whitebgFields(project(patch),{},lookup));
 assert.throws(()=>whitebgBatch(project({sourceIds:[]}),{},'r'),/上传/);
 assert.throws(()=>whitebgBatch(project({sizeMode:'source',sourceSizes:{}}),{},'r'),/尺寸/);
 assert.throws(()=>whitebgBatch({...project({}),mode:'live'},{},'r'),/模型/);
 assert.throws(()=>whitebgBatch(project({model:'seedream5.5',resolution:'4K'}),{},'r'),/1K、2K/);
 assert.throws(()=>whitebgBatch(project({uploadMode:'batch',sourceIds:Array.from({length:24},(_,i)=>'a'+i),quantity:4}),{},'r'),/80/);
});

test('白底图 HTTP：保存、空说明生成、幂等去重、旧版本拒绝、演示队列、恢复与下载',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'shelfie-whitebg-'));
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('启动超时 '+out)),15000);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.stderr.on('data',b=>{out+=b;});child.once('error',reject);});
 const api=async(url,method='GET',body,status=200)=>{const r=await fetch(base+url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined}),data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=';
 const a=await api('/api/assets','POST',{name:'whitebg-test.png',data:image},201);
 let p=await api('/api/projects','POST',{kind:'whitebg',name:'产品白底图验证',mode:'demo',assetIds:[],whitebg:whitebgDefaults()},201);assert.equal(p.kind,'whitebg');
 await api(`/api/projects/${p.id}/whitebg-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:p.updatedAt},400);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,whitebg:{...p.whitebg,sourceIds:[a.id],sourceSizes:{[a.id]:{width:1,height:1}},quantity:2}});assert.deepEqual(p.assetIds,[a.id]);
 await api(`/api/projects/${p.id}/whitebg-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:'stale'},409);
 const requestId=crypto.randomUUID(),q=await api(`/api/projects/${p.id}/whitebg-generate`,'POST',{requestId,updatedAt:p.updatedAt},202);assert.equal(q.jobs.length,2);assert.ok(q.jobs.every(j=>j.whitebg&&j.prompt.includes('RGB(255,255,255)')));
 const dupe=await api(`/api/projects/${p.id}/whitebg-generate`,'POST',{requestId,updatedAt:'stale'});assert.equal(dupe.batchId,q.batchId);
 let state;for(let i=0;i<100;i++){state=await api('/api/state');if(state.jobs.length===2&&state.jobs.every(j=>j.status==='succeeded'))break;await new Promise(r=>setTimeout(r,30));}assert.ok(state.jobs.every(j=>j.status==='succeeded'&&j.mode==='demo'));
 const restored=await api(`/api/batches/${q.batchId}/restore`,'POST',{},201);assert.equal(restored.kind,'whitebg');assert.deepEqual(restored.whitebg,p.whitebg);assert.notEqual(restored.id,p.id);
 const zip=await fetch(base+`/api/batches/${q.batchId}/export`);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
 await api(`/api/projects/${p.id}/generate`,'POST',{},400);
 for(const url of ['/whitebg.js','/whitebg.css'])assert.equal((await fetch(base+url)).status,200);
 }finally{if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-whitebg-'));await rm(dir,{recursive:true,force:true});}
});
