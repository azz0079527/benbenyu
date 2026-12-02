import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {strategyFixture,commercialVisualFixture} from './helpers/creative-strategy.mjs';

test('普通套图真实HTTP流程使用两个模型接口，校验响应并复用已付策略',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'sets-alignment-http-'));let child,fail=true;
 const calls=[];
 const mocks=['strategy','plan'].map(tool=>http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);calls.push({tool,body});
  res.setHeader('Content-Type','application/json');
  if(tool==='plan'&&fail){res.writeHead(400);res.end(JSON.stringify({error:{message:'fixture failure'}}));return;}
  const output=tool==='strategy'?{creativeStrategy:strategyFixture()}:{...commercialVisualFixture(),globalVisualDirection:'统一商品外观与柔和侧光',items:[{name:'商品主图',role:'呈现外观',prompt:'保留真实杯身，以柔和侧光呈现透明质感',lockedCopy:{headline:'透明杯身',subheadline:'呈现杯具本色',paramText:''},imgRatio:'1:1',referenceImageNumbers:[1]}]};
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}],usage:{prompt_tokens:13,completion_tokens:17}}));
 }));
 try{
  await Promise.all(mocks.map(s=>new Promise(r=>s.listen(0,'127.0.0.1',r))));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,STUDIO_STORAGE_KEY:randomBytes(32).toString('base64'),ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0',ALLOW_BROWSER_API_KEY_ENTRY:'1',AI_BASE_URL:'',AI_API_KEY:'',AI_TEXT_MODEL:'',AI_IMAGE_MODEL:'',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},windowsHide:true,stdio:['ignore','pipe','pipe']});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);reject(Error('服务退出 '+code));});});
  const api=async(route,method='GET',body,status=200)=>{const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;};
  await api('/api/state');
  for(const [i,tool] of ['strategy','plan'].entries())await api('/api/settings/models','POST',{type:'text',model:i?'doubao-seed-2-1-lite-260915':'doubao-seed-2-1-pro-260915',name:tool,enabled:true,baseUrl:`http://127.0.0.1:${mocks[i].address().port}/v1`,apiKey:'fixture-'+tool,reasoningEffort:i?'minimal':'high',toolChanges:[{id:tool,assigned:true}]});
  await api('/api/settings/services','POST',{textServiceEnabled:true,imageServiceEnabled:false,acknowledgeCost:true});
  const config=await api('/api/settings/tools');
  const tools=Object.fromEntries(config.tools.map(t=>[t.id,{modelId:t.modelId||'',model:t.model||'',maxOutputTokens:t.id==='strategy'?101:t.id==='plan'?202:null}]));
  await api('/api/settings/tools','POST',{tools});
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
  const asset=await api('/api/assets','POST',{name:'商品.png',data:'data:image/png;base64,'+png},201);
  const p=await api('/api/projects','POST',{kind:'sets',product:'透明杯',brief:'透明杯身，尺寸待确认',assetIds:[asset.id],textMode:'live',mode:'demo',researchEnabled:false,visualReviewEnabled:false,planningMode:'free',freeTypes:[{typeId:'white',count:1}],executionMode:'confirm'},201);
  await api(`/api/projects/${p.id}/plan`,'POST',{},500);
  assert.equal(calls.filter(c=>c.tool==='strategy').length,1);
  fail=false;const result=await api(`/api/projects/${p.id}/plan`,'POST',{});
  assert.equal(calls.filter(c=>c.tool==='strategy').length,1);assert.equal(result.planSource,'ai');assert.ok(result.cards.length);assert.equal(result.creativeStrategy.selectedId,'a');
  assert.equal(calls[0].body.max_tokens,101);assert.equal(calls[0].body.reasoning_effort,'high');
  assert.equal(calls.at(-1).body.max_tokens,202);assert.equal(calls.at(-1).body.reasoning_effort,'minimal');
  const report=await api('/api/settings/tools?module=sets');assert.ok(report.recent.some(r=>r.tool==='strategy'&&r.projectId===p.id&&r.inputTokens===13));assert.ok(report.recent.some(r=>r.tool==='plan'&&r.projectId===p.id&&r.outputTokens===17));
 }finally{
  if(child?.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});
  for(const s of mocks){s.closeAllConnections();await new Promise(r=>s.close(r));}
  assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});
 }
});
