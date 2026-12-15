import test from 'node:test';
import assert from 'node:assert/strict';
import {highlightsFields,highlightsBatch} from '../lib/highlights.mjs';
function project(highlights){
 return {kind:'highlights',id:'test',mode:'demo',...highlightsFields({kind:'highlights',highlights},{},id=>({mime:'image/png',deleted:id==='gone'}))};
}
test('batch isolates products and keeps style reference last',()=>{
 const p=project({sourceIds:['a','b'],uploadMode:'batch',referenceId:'style',quantity:2,language:'英文',sellingPoints:'双层杯壁',display:'左图右文',productType:'玻璃杯',prompt:'侧光'});
 const {jobs,batch}=highlightsBatch(p,{},'test');
 assert.deepEqual(jobs.map(j=>j.assetIds),[['a','style'],['a','style'],['b','style'],['b','style']]);
 assert.equal(batch.kind,'highlights');
 assert.match(jobs[0].prompt,/玻璃杯.*英文.*双层杯壁.*左图右文.*侧光/s);
 assert.notEqual(jobs[0].prompt,jobs[1].prompt);
});
test('limits and invalid references',()=>{
 for(const input of [{sourceIds:['a','b']},{sourceIds:['a'],referenceId:'a'},{referenceId:'gone'},{prompt:'a'.repeat(2001)},{quantity:5},{market:42},{sellingPoints:'a'.repeat(501)},{uploadMode:'batch',sourceIds:Array.from({length:25},(_,i)=>String(i))}])assert.throws(()=>project(input));
 assert.throws(()=>highlightsBatch(project({}),{},'test'));
 const p=project({uploadMode:'batch',sourceIds:Array.from({length:24},(_,i)=>String(i)),quantity:4});
 assert.equal(highlightsBatch(p,{},'test').jobs.length,96);
});
test('source ratio without reference',()=>{
 const p=project({sourceIds:['a'],sizeMode:'source',sourceSizes:{a:{width:200,height:100}}});
 const [job]=highlightsBatch(p,{},'test').jobs;
 assert.equal(job.size,'1024x512');
 assert.deepEqual(job.assetIds,['a']);
});

import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
test('卖点图 HTTP：保存、空说明生成、幂等去重、旧版本拒绝、演示队列、恢复与下载',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'shelfie-highlights-'));
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('启动超时 '+out)),15000);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.stderr.on('data',b=>{out+=b;});child.once('error',reject);});
 const api=async(url,method='GET',body,status=200)=>{const r=await fetch(base+url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined}),data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=';
 const ref=await api('/api/assets','POST',{name:'style.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},201);
 const a=await api('/api/assets','POST',{name:'highlights-test.png',data:image},201);
 let p=await api('/api/projects','POST',{kind:'highlights',name:'产品卖点图验证',mode:'demo',assetIds:[],highlights:{}},201);assert.equal(p.kind,'highlights');
 await api(`/api/projects/${p.id}/highlights-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:p.updatedAt},400);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,highlights:{...p.highlights,sourceIds:[a.id],referenceId:ref.id,sourceSizes:{[a.id]:{width:1,height:1}},quantity:2}});assert.deepEqual(p.assetIds,[a.id,ref.id]);
 await api(`/api/projects/${p.id}/highlights-generate`,'POST',{requestId:crypto.randomUUID(),updatedAt:'stale'},409);
 const requestId=crypto.randomUUID(),q=await api(`/api/projects/${p.id}/highlights-generate`,'POST',{requestId,updatedAt:p.updatedAt},202);assert.equal(q.jobs.length,2);assert.ok(q.jobs.every(j=>j.highlights&&j.prompt.includes('卖点图')));
 const dupe=await api(`/api/projects/${p.id}/highlights-generate`,'POST',{requestId,updatedAt:'stale'});assert.equal(dupe.batchId,q.batchId);
 let state;for(let i=0;i<100;i++){state=await api('/api/state');if(state.jobs.length===2&&state.jobs.every(j=>j.status==='succeeded'))break;await new Promise(r=>setTimeout(r,30));}assert.ok(state.jobs.every(j=>j.status==='succeeded'&&j.mode==='demo'));
 const restored=await api(`/api/batches/${q.batchId}/restore`,'POST',{},201);assert.equal(restored.kind,'highlights');assert.deepEqual(restored.highlights,p.highlights);assert.notEqual(restored.id,p.id);
 const zip=await fetch(base+`/api/batches/${q.batchId}/export`);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
 await api(`/api/projects/${p.id}/generate`,'POST',{},400);
 for(const url of ['/highlights.js','/whitebg.js','/whitebg.css'])assert.equal((await fetch(base+url)).status,200);
 }finally{if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-highlights-'));await rm(dir,{recursive:true,force:true});}
});


test('无文案不传入标题',()=>{
 const p=project({sourceIds:['a'],language:'无文案',headline:'不可出现'});
 const [job]=highlightsBatch(p,{},'test').jobs;
 assert.match(job.prompt,/禁止新增/);
 assert.doesNotMatch(job.prompt,/不可出现/);
});
