import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {retouchDefaults,retouchFields,retouchBatch} from '../lib/retouch.mjs';
const lookup=id=>typeof id==='string'&&/^a\d+$/.test(id)?{id,mime:'image/png'}:null;
const project=patch=>({id:'p',name:'精修',kind:'retouch',mode:'demo',retouch:{...retouchDefaults(),sourceIds:['a1'],sourceSizes:{a1:{width:800,height:1200}},...patch}});
test('两种精修模式允许空说明，每个批量任务仅接收一张原图并保留独立比例与快照',()=>{
 let p=project({uploadMode:'batch',sourceIds:['a1','a2'],sourceSizes:{a1:{width:800,height:1200},a2:{width:1600,height:800}},quantity:2});
 Object.assign(p,retouchFields(p,{},lookup));const out=retouchBatch(p,{},'r');
 assert.equal(out.jobs.length,4);assert.deepEqual(out.jobs.map(j=>j.assetIds),[['a1'],['a1'],['a2'],['a2']]);assert.equal(out.jobs[0].size,'680x1024');assert.equal(out.jobs[2].size,'1024x512');assert.match(out.jobs[0].prompt,/保持原有构图/);assert.match(out.jobs[0].prompt,/品牌标识/);
 p.retouch.retouchMode='extract';p.retouch.prompt='修改后';assert.equal(out.batch.snapshot.retouch.prompt,'');assert.match(retouchBatch(p,{},'r2').jobs[0].prompt,/提取参考图中的主体/);
});
test('校验文件、批量上限、单产品数量、服务能力、异常尺寸与总张数',()=>{
 for(const patch of [{prompt:'字'.repeat(2001)},{sourceIds:['missing']},{sourceIds:['a1','a1']},{sourceIds:['a1','a2']},{quantity:21},{quantity:1.5},{width:0},{resolution:'8K'},{uploadMode:'bad'},{retouchMode:'bad'},{sourceSizes:{a1:{width:0,height:3}}},{uploadMode:'batch',quantity:5},{uploadMode:'batch',sourceIds:Array.from({length:25},(_,i)=>'a'+i)}])assert.throws(()=>retouchFields(project(patch),{},lookup));
 assert.throws(()=>retouchBatch(project({sourceIds:[]}),{},'r'),/上传/);
 assert.throws(()=>retouchBatch(project({sourceSizes:{}}),{},'r'),/尺寸/);
 assert.throws(()=>retouchBatch({...project({}),mode:'live'},{},'r'),/模型/);
 assert.throws(()=>retouchBatch(project({model:'seedream5.5',resolution:'4K'}),{},'r'),/1K、2K/);
 assert.throws(()=>retouchBatch(project({uploadMode:'batch',sourceIds:Array.from({length:24},(_,i)=>'a'+i),quantity:4}),{},'r'),/80/);
});
test('精修 HTTP：保存、空说明生成、幂等去重、旧版本拒绝、演示队列、恢复与下载',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'shelfie-retouch-'));
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('启动超时 '+out)),15000);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.stderr.on('data',b=>{out+=b;});child.once('error',reject);});
 const api=async(url,method='GET',body,status=200)=>{const r=await fetch(base+url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined}),data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=';
 const a=await api('/api/assets','POST',{name:'retouch-test.png',data:image},201);
 let p=await api('/api/projects','POST',{kind:'retouch',name:'产品精修验证',mode:'demo',assetIds:[],retouch:retouchDefaults()},201);assert.equal(p.kind,'retouch');
 await api(`/api/projects/${p.id}/retouch-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:p.updatedAt},400);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,retouch:{...p.retouch,sourceIds:[a.id],sourceSizes:{[a.id]:{width:1,height:1}},quantity:2}});assert.deepEqual(p.assetIds,[a.id]);
 await api(`/api/projects/${p.id}/retouch-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:'stale'},409);
 const requestId=crypto.randomUUID(),q=await api(`/api/projects/${p.id}/retouch-generate`,'POST',{requestId,updatedAt:p.updatedAt},202);assert.equal(q.jobs.length,2);assert.ok(q.jobs.every(j=>j.retouch&&j.prompt.includes('保持原有构图')));
 const dupe=await api(`/api/projects/${p.id}/retouch-generate`,'POST',{requestId,updatedAt:'stale'});assert.equal(dupe.batchId,q.batchId);
 let state;for(let i=0;i<100;i++){state=await api('/api/state');if(state.jobs.length===2&&state.jobs.every(j=>j.status==='succeeded'))break;await new Promise(r=>setTimeout(r,30));}assert.ok(state.jobs.every(j=>j.status==='succeeded'&&j.mode==='demo'));
 const restored=await api(`/api/batches/${q.batchId}/restore`,'POST',{},201);assert.equal(restored.kind,'retouch');assert.deepEqual(restored.retouch,p.retouch);assert.notEqual(restored.id,p.id);
 const zip=await fetch(base+`/api/batches/${q.batchId}/export`);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
 await api(`/api/projects/${p.id}/generate`,'POST',{},400);
 for(const url of ['/retouch.js','/retouch.css'])assert.equal((await fetch(base+url)).status,200);
 }finally{if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-retouch-'));await rm(dir,{recursive:true,force:true});}
});
