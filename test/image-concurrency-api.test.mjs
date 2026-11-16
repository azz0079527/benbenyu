import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
test('后台修改并发立即补足排队任务，调低不中断已开始请求；完成结果与阶段计时持久化',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'concurrent-api-'));let child;const pending=[];let active=0,peak=0,calls=0;
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const upstream=http.createServer(async(req,res)=>{for await(const _ of req){}active++;calls++;peak=Math.max(peak,active);pending.push(()=>{active--;res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({data:[{b64_json:png}]}));});});
 await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
 const until=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,15));}throw Error('条件等待超时');};
 try{
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',ALLOW_TEXT_REQUESTS:'0',AI_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,AI_API_KEY:'mock',AI_IMAGE_BASE_URL:`http://127.0.0.1:${upstream.address().port}`,AI_IMAGE_API_KEY:'mock',AI_IMAGE_MODEL:'mock-image'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  let cookie;
  async function api(route,method='GET',body,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
  const asset=await api('/api/assets','POST',{name:'杯.png',data:'data:image/png;base64,'+png},201);
  const login=await globalThis.fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'workflow-admin',password:'Workflow-test-password-938!'})});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
  const admin=(await api('/api/admin/overview')).users[0];assert.equal(admin.imageConcurrency,1);
  let p=await api('/api/projects','POST',{kind:'sets',product:'杯',assetIds:[asset.id],mainCount:1,detailCount:3,textMode:'demo',executionMode:'confirm',mode:'live'},201);
  p=await api(`/api/projects/${p.id}/plan`,'POST',{});const submitted=await api(`/api/projects/${p.id}/generate`,'POST',{},202);
  await until(()=>calls===1);assert.equal(active,1);
  await api(`/api/auth/users/${admin.id}/concurrency`,'POST',{imageConcurrency:2});await until(()=>calls===2);assert.equal(active,2);
  await api(`/api/auth/users/${admin.id}/concurrency`,'POST',{imageConcurrency:1});pending.shift()();
  await until(async()=> (await api('/api/state')).jobs.filter(j=>j.status==='succeeded').length===1);assert.equal(calls,2);assert.equal(active,1);
  pending.shift()();await until(()=>calls===3);assert.equal(active,1);pending.shift()();await until(()=>calls===4);pending.shift()();
  await until(async()=> (await api('/api/state')).jobs.filter(j=>j.status==='succeeded').length===4);
  const state=await api('/api/state');assert.equal(peak,2);assert.equal(calls,4);assert.ok(state.jobs.every(j=>j.timing?.headersReceivedAt&&j.timing?.savedAt));assert.equal(state.batches.find(b=>b.id===submitted.batchId).counts.succeeded,4);
  assert.equal((await api('/api/admin/overview')).users.find(u=>u.id===admin.id).imageConcurrency,1);
 }finally{for(const finish of pending)finish();if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}await new Promise(r=>upstream.close(r));await rm(dir,{recursive:true,force:true});}
});
