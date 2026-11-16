import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {smartFields,smartBatch,smartDefaults,normalizeSmartPlan} from '../lib/smart.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const findAsset=id=>/^a\d+$/.test(id)?{id,mime:'image/png'}:null;
test('智能创作支持10张素材、快捷20张、独立快照及多任务上限',()=>{
 const p={id:'smart-test',kind:'smart',name:'智能创作测试',mode:'demo',assetIds:Array.from({length:10},(_,i)=>'a'+i),smart:{...smartDefaults(),prompt:'简洁商品主图',quantity:20}};
 Object.assign(p,smartFields(p,{},findAsset));
 const out=smartBatch(p,{},'request-1');assert.equal(out.jobs.length,20);assert.equal(out.jobs[0].assetIds.length,10);assert.equal(out.jobs[0].smart,true);assert.equal(out.batch.kind,'smart');
 p.smart.prompt='已修改';assert.equal(out.batch.snapshot.smart.prompt,'简洁商品主图');
 assert.throws(()=>smartFields({...p,assetIds:[...p.assetIds,'a10']},{},findAsset),/最多 10/);
 assert.throws(()=>smartFields({...p,smart:{...p.smart,quantity:21}},{},findAsset),/1–20/);
 const tasks=normalizeSmartPlan({tasks:Array.from({length:20},(_,i)=>({name:'任务'+i,prompt:'场景图'}))},p);assert.equal(tasks.length,15);assert.equal(tasks[0].quantity,4);
 Object.assign(p,smartFields({...p,smart:{...p.smart,mode:'agent',tasks}},{},findAsset));assert.equal(smartBatch(p,{},'request-2').jobs.length,60);
 p.smart.tasks.push(...tasks.map(t=>({...t,id:crypto.randomUUID()})));assert.throws(()=>smartBatch(p,{},'request-3'),/80/);
});
test('智能创作拒绝未选素材、空提示词与非法尺寸',()=>{
 const p={id:'p',kind:'smart',assetIds:['a0'],smart:{...smartDefaults(),prompt:'主图',mode:'agent',tasks:[{...smartDefaults(),id:'t',name:'任务',prompt:'主图',quantity:1,refIds:['bad']}]}};
 assert.throws(()=>smartFields(p,{},findAsset),/无效素材/);
 p.smart.tasks[0].refIds=['a0'];p.smart.tasks[0].quantity=5;assert.throws(()=>smartFields(p,{},findAsset),/1–4/);
 p.smart.tasks[0].quantity=1;p.smart.tasks[0].width=0;assert.throws(()=>smartFields(p,{},findAsset),/宽度/);
 const blank={...p,smart:{...smartDefaults(),prompt:''}};assert.throws(()=>smartBatch(blank,{},'r'),/描述/);
});
test('智能创作 HTTP：新建、规则策划、演示队列、去重、历史恢复与原模块兼容',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),dir=await mkdtemp(path.join(tmpdir(),'shelfie-smart-'));
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{out+=b;const match=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});child.once('error',reject);});
 const api=async(url,method='GET',body,status=200)=>{const r=await fetch(base+url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 let p=await api('/api/projects','POST',{kind:'smart',name:'智能创作流程测试',assetIds:[],mode:'demo',smart:{...smartDefaults(),prompt:'自然光商品主图',quantity:1}},201);assert.equal(p.kind,'smart');
 const plan=await api(`/api/projects/${p.id}/smart-plan`,'POST',{local:true});assert.equal(plan.tasks.length,3);assert.equal(plan.source,'local');
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,smart:{...p.smart,mode:'agent',tasks:plan.tasks}});
 const requestId=crypto.randomUUID(),queued=await api(`/api/projects/${p.id}/smart-generate`,'POST',{requestId,updatedAt:p.updatedAt},202);assert.equal(queued.jobs.length,3);
 const duplicate=await api(`/api/projects/${p.id}/smart-generate`,'POST',{requestId,updatedAt:p.updatedAt});assert.equal(duplicate.batchId,queued.batchId);
 let state;for(let i=0;i<120;i++){state=await api('/api/state');if(state.jobs.length===3&&state.jobs.every(j=>j.status==='succeeded'))break;await new Promise(r=>setTimeout(r,30));}
 assert.ok(state.jobs.every(j=>j.status==='succeeded'));assert.ok(state.jobs.every(j=>j.mode==='demo'));
 const restore=await api(`/api/batches/${queued.batchId}/restore`,'POST',{},201);assert.equal(restore.kind,'smart');assert.equal(restore.smart.tasks.length,3);assert.notEqual(restore.id,p.id);
 const zip=await fetch(base+`/api/batches/${queued.batchId}/export`);assert.equal(zip.status,200);assert.equal(Buffer.from(await zip.arrayBuffer()).readUInt32LE(0),0x04034b50);
 await api(`/api/projects/${p.id}/generate`,'POST',{},400);
 const single=await api('/api/projects','POST',{kind:'single',name:'原单图仍可使用',assetIds:[],mode:'demo'},201);assert.equal(single.kind,'single');
 for(const url of ['/smart.js','/smart.css','/boot.js'])assert.equal((await fetch(base+url)).status,200);
 }finally{if(child.exitCode===null){await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-smart-'));await rm(dir,{recursive:true,force:true});}
});
