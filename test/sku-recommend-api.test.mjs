import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
test('SKU推荐接口更新原任务、保存参考绑定、不提交生图，坏结果保留原方案',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'sku-recommend-'));let child,bad=false,calls=0,comparisons=0;
 const mock=http.createServer(async(req,res)=>{let raw='';for await(const b of req)raw+=b;assert.equal(req.url,'/v1/chat/completions');const prompt=JSON.parse(raw).messages[1].content[0].text;res.setHeader('Content-Type','application/json');
  if(prompt.startsWith('校验常规电商套图收到的商品原图')){
   comparisons++;
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({verdict:'same'})}}]}));
   return;
  }
  calls++;
  if(prompt.includes('只重写这一张')){res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({description:'两款错落展示，保留主题',prompt:'完整新方案，同时展示所选两款杯子，不标注未知容量。'})}}]}));return;}if(!prompt.includes('已有任务：')){res.writeHead(400);res.end('{}');return;}const tasks=JSON.parse(prompt.split('已有任务：')[1].split('\n')[0]);const items=tasks.map((c,i)=>({id:c.id,skuIds:bad?['a']:i%2?['a']:['b'],description:'重新安排款式',prompt:'更新后的画面描述'}));res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({items})}}]}));});
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_TEXT_REQUESTS:'1',ALLOW_MODEL_REQUESTS:'0',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock',AI_TEXT_MODEL:'mock'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timeout=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timeout);resolve(m[0]);}});child.on('error',reject);});
  async function api(route,method='GET',body,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;}
  const image=await api('/api/assets','POST',{name:'图.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='},201);
  let p=await api('/api/projects','POST',{kind:'sets',product:'杯子',assetIds:[image.id],multiSku:true,executionMode:'confirm',textMode:'demo',mode:'demo',mainCount:1,detailCount:3,skus:[{id:'a',name:'款A',assetIds:[image.id]},{id:'b',name:'款B',assetIds:[image.id]}]},201);
  p=await api(`/api/projects/${p.id}/plan`,'POST',{});const ids=p.cards.map(c=>c.id);
  p=await api(`/api/projects/${p.id}/recommend-skus`,'POST',{});assert.deepEqual(p.cards.map(c=>c.id),ids);assert.deepEqual(p.cards[0].skuIds,['b']);assert.equal(p.cards[0].prompt,'更新后的画面描述');assert.deepEqual(p.cards[0].referenceAssetIds,[image.id]);
  const state=await api('/api/state');assert.equal(state.jobs.length,0);assert.deepEqual(state.projects.find(v=>v.id===p.id).cards,p.cards);
  bad=true;await api(`/api/projects/${p.id}/recommend-skus`,'POST',{},400);assert.deepEqual((await api(`/api/projects/${p.id}`)).cards,p.cards);assert.equal(calls,2);
  // Isolate mode changes: saving this change invalidates the plan, including after reopening.
  const second=await api('/api/assets','POST',{name:'款B.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},201);
  const fresh=await api('/api/projects','POST',{kind:'sets',product:'杯子',assetIds:[image.id,second.id],multiSku:true,executionMode:'confirm',textMode:'demo',mode:'demo',mainCount:1,detailCount:3,skus:[{id:'a',name:'款A',assetIds:[image.id]},{id:'b',name:'款B',assetIds:[second.id]}]},201);
  assert.equal(comparisons,1);
  const copy=await api('/api/projects/'+fresh.id+'/plan','POST',{});
  const route='/api/projects/'+copy.id;
  const assignments=copy.cards.map(c=>c.skuIds);
  await api(route,'PUT',{...copy,multiSku:false});
  const paused=await api(route);
  assert.deepEqual(paused.cards.map(c=>c.pausedSkuIds),assignments);
  assert.deepEqual(paused.cards.map(c=>c.referenceAssetIds),copy.cards.map(c=>c.referenceAssetIds));
  assert.ok(paused.cards.every(c=>!c.skuIds.length));
  const restored=await api(route,'PUT',{...paused,multiSku:true});
  assert.deepEqual(restored.cards.map(c=>c.skuIds),assignments);
  assert.ok(restored.cards.every(c=>!c.skuNeedsRewrite));
  assert.equal(restored.setsPlanNeedsReview,true);
  restored.cards[1].skuIds=['a','b'];
  const changed=await api(route,'PUT',restored);
  const pending=await api(route,'PUT',{...changed,multiSku:false});
  assert.equal(pending.cards[1].skuNeedsRewrite,true);
  const rejected=await api(route+'/generate','POST',{cardIds:[pending.cards[1].id]},409);
  assert.match(rejected.error,/重新策划/);
  assert.equal((await api('/api/state')).jobs.length,0);
  const reopened=await api(route,'PUT',{...pending,multiSku:true});
  assert.equal(reopened.cards[1].skuNeedsRewrite,true);
  assert.deepEqual(reopened.cards[1].skuIds,['a','b']);
  const otherCards=p.cards.slice(1);p.cards[0].skuIds=['a','b'];p=await api(`/api/projects/${p.id}`,'PUT',p);assert.equal(p.cards[0].skuNeedsRewrite,true);
  await api(`/api/projects/${p.id}/generate`,'POST',{cardIds:[p.cards[0].id]},400);
  p=await api(`/api/projects/${p.id}/rewrite-sku-task`,'POST',{cardId:p.cards[0].id});assert.equal(p.cards[0].skuNeedsRewrite,false);assert.deepEqual(p.cards[0].skuIds,['a','b']);assert.ok(p.cards[0].prompt.startsWith('完整新方案'));assert.deepEqual(p.cards.slice(1),otherCards);
  p=await api(`/api/projects/${p.id}`,'PUT',p);assert.equal(p.cards[0].skuNeedsRewrite,false);
  await api(`/api/projects/${p.id}/generate`,'POST',{cardIds:[p.cards[0].id]},202);assert.equal(calls,3);
 }finally{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}mock.closeAllConnections();await new Promise(r=>mock.close(r));assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});}
});
