import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {textEditBatch} from '../lib/image-text-edit.mjs';
test('文字修改拒绝无效来源、空白或没有变化的替换',()=>{
 const source={id:'j',projectId:'p',status:'succeeded',mode:'live',size:'2048x2048',title:'主图'},asset={id:'a',source:'ai',mime:'image/png'};
 assert.throws(()=>textEditBatch(source,asset,{},{}),/原文字/);
 assert.throws(()=>textEditBatch(source,asset,{},{original:'原文',replacement:'原文'}),/相同/);
 assert.throws(()=>textEditBatch({...source,mode:'demo'},asset,{},{original:'原文'}),/AI/);
 const result=textEditBatch(source,asset,{id:'p'},{original:'原文',replacement:''});
 assert.deepEqual(result.jobs[0].assetIds,['a']);assert.match(result.jobs[0].prompt,/为空表示删除/);assert.equal(result.jobs[0].size,'2048x2048');
});
test('成品图文字修改进入独立批次、使用成品参考、保留原图及草稿、阻止重复提交并记录失败',async()=>{
 const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dir=await mkdtemp(path.join(tmpdir(),'shelfie-text-edit-'));
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const requests=[];let child,base;
 const mock=http.createServer(async(req,res)=>{const chunks=[];for await(const chunk of req)chunks.push(chunk);const raw=Buffer.concat(chunks).toString();requests.push(raw);res.setHeader('Content-Type','application/json');if(raw.includes('局部文字编辑任务'))await new Promise(r=>setTimeout(r,250));if(raw.includes('模拟失败')){res.writeHead(503);res.end('{}');return;}res.end(JSON.stringify({data:[{b64_json:png}]}));});
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock',AI_IMAGE_MODEL:'mock-image',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
  base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  async function api(p,method='GET',body,status=200){const r=await fetch(base+p,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
  async function settled(jobId){for(let i=0;i<100;i++){const s=await api('/api/state'),j=s.jobs.find(j=>j.id===jobId);if(j&&!['queued','running'].includes(j.status))return {s,j};await new Promise(r=>setTimeout(r,30));}throw Error('任务超时');}
  const a=await api('/api/assets','POST',{name:'商品.png',data:'data:image/png;base64,'+png},201);
  let project=await api('/api/projects','POST',{name:'杯子',product:'杯子',assetIds:[a.id],kind:'sets',planningMode:'free',freeTypes:[{typeId:'white',count:1}],executionMode:'confirm',textMode:'demo',mode:'live'},201);
  project=await api(`/api/projects/${project.id}/plan`,'POST',{});
  const generation=await api(`/api/projects/${project.id}/generate`,'POST',{},202);
  const {s:first,j:source}=await settled(generation.jobs[0].id);assert.equal(source.status,'succeeded');
  const endpoint=`/api/jobs/${source.id}/edit-text`,body={original:'原文字',replacement:'全新文字',instructions:'保持原字号'};
  const beforeQuote=requests.length,quote=await api(endpoint+'/estimate');
  assert.equal(typeof quote.cost,'number');assert.ok(quote.cost>=0);assert.equal(quote.model,source.model);assert.equal(requests.length,beforeQuote,'报价不调用图片模型');
  await api(endpoint,'POST',{},400);
  const queued=await api(endpoint,'POST',body,202);
  await api(endpoint,'POST',body,409);
  const {s,j}=await settled(queued.jobs[0].id);assert.equal(j.status,'succeeded');
  assert.notEqual(j.resultId,source.resultId);assert.notEqual(j.batchId,source.batchId);assert.equal(j.size,source.size);assert.equal(j.model,source.model);
  assert.deepEqual(j.assetIds,[source.resultId]);assert.equal(j.textEdit.sourceJobId,source.id);
  assert.deepEqual(s.jobs.find(j=>j.id===source.id),source);assert.deepEqual(s.projects.find(p=>p.id===project.id),first.projects.find(p=>p.id===project.id));
  const originalFile=first.assets.find(a=>a.id===source.resultId).filename;
  assert.ok(requests[1].includes(originalFile));assert.ok(!requests[1].includes(a.filename));assert.ok(requests[1].includes('全新文字'));assert.equal(requests.length,2);
  const imageEdit=await api(endpoint,'POST',{mode:'image',instructions:'缩小主体，留出上下空间，保留商品原色'},202);
  const {j:edited}=await settled(imageEdit.jobs[0].id);assert.equal(edited.status,'succeeded');assert.deepEqual(edited.assetIds,[source.resultId,a.id]);
  assert.ok(requests[2].includes(originalFile));assert.ok(requests[2].includes(a.filename));assert.ok(requests[2].includes('最初的商品原图'));assert.equal(requests.length,3);
  const failed=await api(endpoint,'POST',{...body,instructions:'模拟失败'},202);
  const {j:error}=await settled(failed.jobs[0].id);assert.equal(error.status,'failed');assert.match(error.error,/503/);assert.equal(requests.length,4);
 }finally{
  if(child&&child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill();await exited;}
  mock.closeAllConnections();await new Promise(r=>mock.close(r));
  assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-text-edit-'));await rm(dir,{recursive:true,force:true});
 }
});
