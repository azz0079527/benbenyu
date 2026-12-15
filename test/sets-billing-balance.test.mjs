import {confirmReason,mockPlanning} from './helpers/billing-planning.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {FEATURES} from '../lib/management.mjs';

test('电商套图整批、单张和失败项重试按提交范围提示积分，预扣退款保持原子性',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-sets-balance-'));
 let child,base,failNext=0,imageCalls=0;
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const mock=http.createServer(async(req,res)=>{let raw='';for await(const b of req)raw+=b;if(req.url.includes('chat/completions'))return mockPlanning(raw,res);imageCalls++;const failed=failNext-->0;await new Promise(r=>setTimeout(r,30));res.setHeader('Content-Type','application/json');res.writeHead(failed?503:200);res.end(JSON.stringify(failed?{}:{data:[{b64_json:png}]}));});
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'local-test',AI_TEXT_MODEL:'fixture-text',ALLOW_TEXT_REQUESTS:'1',AI_IMAGE_MODEL:'mock-image',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
  base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);child.on('exit',code=>{if(code){clearTimeout(timer);reject(Error('服务退出 '+code));}});});
  async function call(route,method='GET',body,cookie,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
  const admin=await call('/api/auth/setup','POST',{username:'admin',password:'Local-test-938!'},null,201),ac=admin.cookie;
  const member=await call('/api/auth/users','POST',{username:'member',password:'Local-test-938!'},ac,201),uid=member.data.user.id;
  const {cookie:mc}=await call('/api/auth/login','POST',{username:'member',password:'Local-test-938!'});
  const api=async(route,method,body,status)=> (await call(route,method,body,mc,status)).data;
  const credit=amount=>call(`/api/admin/users/${uid}/points`,'POST',{amount,reason:'验收积分',requestId:crypto.randomUUID()},ac);
  const wallet=async()=> (await api('/api/account/summary')).wallet;
  const state=()=>api('/api/state');
  // Sets starts are staggered by four seconds, including failed retries.
  async function settled(batchId){const deadline=Date.now()+20000;while(Date.now()<deadline){const s=await state(),jobs=s.jobs.filter(j=>j.batchId===batchId);if(jobs.length&&jobs.every(j=>['succeeded','failed'].includes(j.status)))return jobs;await new Promise(r=>setTimeout(r,100));}throw Error('生成超时');}
  async function unchangedSubmission(route,body,required,balance){const before=await state(),w=await wallet(),calls=imageCalls;const error=await api(route,'POST',body,402);assert.equal(error.error,`积分不足：本次需要 ${required} 积分，可用 ${balance} 积分，还差 ${required-balance} 积分。`);const after=await state();assert.deepEqual(after.jobs,before.jobs);assert.deepEqual(after.batches,before.batches);assert.deepEqual(await wallet(),w);assert.equal(imageCalls,calls);}
  await call('/api/admin/prices','POST',{prices:{...Object.fromEntries(FEATURES.map(f=>[f.key,0])),image_sets:15}},ac);
  await credit(10);
  const asset=await api('/api/assets','POST',{name:'杯子.png',data:'data:image/png;base64,'+png},201);
  let project=await api('/api/projects','POST',{kind:'sets',product:'啤酒杯',evidenceSellingPoints:'透明杯身',brief:'2. 核心卖点\n透明杯身\n\n5. 具体参数\n容量：300ml',language:'无文案',platform:'抖音电商',assetIds:[asset.id],planningMode:'free',freeTypes:[{typeId:'white',count:1},{typeId:'poster',count:1},{typeId:'specs',count:1}],executionMode:'confirm',textMode:'demo',mode:'live',researchEnabled:false,visualReviewEnabled:false},201);
  project=await confirmReason(api,project);
 project=await api(`/api/projects/${project.id}/plan`,'POST',{});
  const route=`/api/projects/${project.id}/generate`;
  await unchangedSubmission(route,{},45,10);
  await unchangedSubmission(route,{cardIds:[project.cards[0].id]},15,10);
  // Count output positions and task-specific prices, rather than multiplying the number of cards.
  await call('/api/admin/prices','POST',{prices:{...Object.fromEntries(FEATURES.map(f=>[f.key,0])),image_sets:15},rules:[{feature:'image_sets',model:'premium-image',resolution:'1K',cost:25}]},ac);
  project.cards[0].imgNum=2;project.cards[0].model='premium-image';project=await api(`/api/projects/${project.id}`,'PUT',project);
  await unchangedSubmission(route,{},80,10);
  project.cards[0].imgNum=1;project.cards[0].model='mock-image';project=await api(`/api/projects/${project.id}`,'PUT',project);
  await credit(90);
  failNext=1;const batch=await api(route,'POST',{},202),partial=await settled(batch.batchId);
  assert.equal(partial.filter(j=>j.status==='succeeded').length,2);const failed=partial.find(j=>j.status==='failed'),successes=partial.filter(j=>j.status==='succeeded');
  assert.equal((await wallet()).balance,70);assert.equal((await wallet()).totalSpent,30);assert.equal((await wallet()).reserved,0);
  failNext=1;await api(`/api/jobs/${failed.id}/retry`,'POST',{},202);await settled(batch.batchId);
  assert.equal((await wallet()).balance,70);assert.equal((await wallet()).totalSpent,30);assert.equal((await wallet()).reserved,0);
  await api(`/api/jobs/${failed.id}/retry`,'POST',{},202);const retried=await settled(batch.batchId);
  assert.equal((await wallet()).balance,55);assert.equal((await wallet()).totalSpent,45);assert.equal(retried.find(j=>j.id===failed.id).attempts,3);
  for(const success of successes)assert.equal(retried.find(j=>j.id===success.id).resultId,success.resultId);
  failNext=3;const allFailed=await api(route,'POST',{},202);assert.ok((await settled(allFailed.batchId)).every(j=>j.status==='failed'));assert.equal((await wallet()).balance,55);assert.equal((await wallet()).reserved,0);
  await credit(-35);await unchangedSubmission(`/api/batches/${allFailed.batchId}/retry`,{},45,20);
  await credit(-10);await unchangedSubmission(`/api/jobs/${allFailed.jobs[0].id}/retry`,{},15,10);
  await credit(35);await api(`/api/batches/${allFailed.batchId}/retry`,'POST',{},202);assert.ok((await settled(allFailed.batchId)).every(j=>j.status==='succeeded'));assert.equal((await wallet()).balance,0);assert.equal((await wallet()).reserved,0);assert.equal((await wallet()).totalSpent,90);
 }finally{
  if(child?.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});
  mock.closeAllConnections();await new Promise(r=>mock.close(r));
  assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-sets-balance-'));await rm(dir,{recursive:true,force:true});
 }
});
