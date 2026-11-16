import {commercialVisualFixture} from './helpers/creative-strategy.mjs';
import {strategyFixture} from './helpers/creative-strategy.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {creativeSummary,explorationHistory,explorationSeed,explorationGuidance,applyExplorationReview} from '../lib/exploration.mjs';

test('探索只携带商品资料、显式偏好和简短历史，不继承旧方案或逐图SKU分配',()=>{
 const p={id:'a',kind:'sets',product:'杯',assetIds:['a','s'],assetPurposes:{s:'spec'},style:'明确选择的复古风',selectedStyleDirectionId:'custom',multiSku:true,executionMode:'auto',globalVisualDirection:'旧方向',cards:[{title:'旧主图',role:'周末聚餐',prompt:'不应把整段旧提示词传入新策划',skuIds:['s1']}]};
 const history=explorationHistory(p,[p,{...p,id:'b',assetIds:['other']}],[]);
 assert.equal(history.length,1);assert.ok(!JSON.stringify(history).includes('整段旧提示词'));
 const seed=explorationSeed(p,history,'request','new','now');
 assert.equal(seed.id,'new');assert.deepEqual(seed.cards,[]);assert.equal(seed.globalVisualDirection,'');assert.equal(seed.style,p.style);assert.equal(seed.executionMode,'confirm');assert.equal(seed.explorationFamilyId,'a');
 assert.match(explorationGuidance(seed),/不从固定风格标签/);assert.match(explorationGuidance(p),/沿用当前创意方向/);assert.equal(p.cards.length,1);
 const many=Array.from({length:10},(_,i)=>({...p,id:'x'+i,globalVisualDirection:'方向'+i}));assert.equal(explorationHistory(p,many,[]).length,5);
 assert.equal(explorationSeed({...p,multiSku:false,executionMode:'auto'},[],'r','n','t').executionMode,'auto');
 assert.deepEqual(creativeSummary(p).tasks,[{title:'旧主图',purpose:'周末聚餐'}]);
});
test('重复检查只改指定任务的创意，保留SKU、参考映射与其他任务',()=>{
 const plan={globalVisualDirection:'新',cards:[{id:'a',skuIds:['x'],referenceAssetIds:['r'],prompt:'旧',role:'旧'},{id:'b',prompt:'参数图'}]};
 const out=applyExplorationReview(plan,{changes:[{index:0,description:'新构图',prompt:'新画面'}],note:'新的场景切入点'});
 assert.deepEqual(out.cards[0].skuIds,['x']);assert.deepEqual(out.cards[0].referenceAssetIds,['r']);assert.deepEqual(out.cards[1],plan.cards[1]);assert.equal(plan.cards[0].prompt,'旧');
 assert.throws(()=>applyExplorationReview(plan,{changes:[{index:9,description:'x',prompt:'x'}],note:'x'}),/检查结果/);
});
test('工作台双按钮说明执行方式，未出图旧策划也能在历史找回',async()=>{
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const ctx=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},console});vm.runInContext(source,ctx);
 ctx.p={cards:[{}],multiSku:true};let html=vm.runInContext('setsPlanningActions(p)',ctx);assert.match(html,/explore-direction/);assert.match(html,/逐步确认/);
 ctx.p={cards:[{}],executionMode:'auto'};assert.match(vm.runInContext('setsPlanningActions(p)',ctx),/自动出图，将使用额度/);
 ctx.p={cards:[]};assert.doesNotMatch(vm.runInContext('setsPlanningActions(p)',ctx),/data-action="explore-direction"/);
});

test('探索API另建任务、重复提交去重、一次检查后按原执行模式生图，旧方案不变',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'exploration-'));let child,calls=0,bad=false,lastPrompt='';
 const mock=http.createServer(async(req,res)=>{
  let raw='';for await(const b of req)raw+=b;calls++;
  const prompt=JSON.parse(raw).messages[1].content[0].text;lastPrompt=prompt;
  const reviewed=prompt.includes('你是电商营销画面审核')?JSON.parse(prompt.split('待审核任务：')[1].split('\n只返回JSON')[0]):null;
  const out=reviewed?{items:reviewed.map(c=>({id:c.id,status:'pass',reason:'测试方案通过'}))}:prompt.includes('你是电商创意审核')?(bad?{changes:'bad'}:{changes:[{index:0,description:'清晨单人餐桌',prompt:'清晨自然光下展示对应杯子，完整商品，留白标题。'}],note:'本次探索清晨独处情境。'}):{...commercialVisualFixture(),creativeStrategy:strategyFixture(),globalVisualDirection:'主题：清晨独处',items:[{name:'主视觉',role:'清晨餐桌',outputKind:'main',prompt:'清晨桌面展示商品',referenceImageNumbers:[1],skuIds:['a']}]};
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));
 });
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_TEXT_REQUESTS:'1',ALLOW_MODEL_REQUESTS:'0',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock',AI_TEXT_MODEL:'mock'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timeout=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timeout);resolve(m[0]);}});child.on('error',reject);});
  let cookie='';
  async function api(route,method='GET',body,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;}
  const session=await api('/api/auth/session');if(session.needsSetup)await api('/api/auth/setup','POST',{username:'qa-exploration',password:'test-only-exploration-password'},201);
  const image=await api('/api/assets','POST',{name:'杯.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='},201);
  let p=await api('/api/projects','POST',{kind:'sets',product:'杯',assetIds:[image.id],planningMode:'free',freeTypes:[{id:'poster',typeId:'poster',name:'主图',goal:'展示商品',outputKind:'main',count:1}],mainCount:1,detailCount:0,researchEnabled:false,visualReviewEnabled:false,textMode:'demo',mode:'demo',executionMode:'confirm',style:'用户手写自然风'},201);
  p=await api(`/api/projects/${p.id}/plan`,'POST',{});const oldCards=p.cards;
  const request={requestId:'exploration-request-001',updatedAt:p.updatedAt};
  let next=await api(`/api/projects/${p.id}/explore`,'POST',request,201);
  assert.notEqual(next.id,p.id);assert.equal(next.cards.length,0);assert.equal(next.style,p.style);assert.equal(next.executionMode,'confirm');assert.equal(calls,0);
  assert.equal((await api(`/api/projects/${p.id}/explore`,'POST',request)).id,next.id);
  next=await api(`/api/projects/${next.id}/plan`,'POST',{});assert.equal(calls,3);assert.equal(next.explorationPending,false);assert.match(next.cards[0].prompt,/清晨自然光/);assert.match(next.explorationNote,/独处/);assert.match(lastPrompt,/待审核任务/);
  const original=await api(`/api/projects/${p.id}`);assert.deepEqual(original.cards,oldCards);assert.equal(original.retainedForExploration,true);assert.equal((await api('/api/state')).jobs.length,0);
  // Normal replanning repeats marketing review, but not the exploration check.
  await api(`/api/projects/${next.id}/plan`,'POST',{});assert.equal(calls,5);assert.match(lastPrompt,/待审核任务/);
  p=await api(`/api/projects/${p.id}`,'PUT',{...original,executionMode:'auto',mode:'demo'});
  const auto=await api(`/api/projects/${p.id}/explore`,'POST',{requestId:'exploration-request-auto',updatedAt:p.updatedAt},201);
  const autoPlan=await api(`/api/projects/${auto.id}/plan`,'POST',{});assert.equal(autoPlan.autoSubmission.status,'queued');assert.equal(calls,8);
  const state=await api('/api/state');const batch=state.batches.find(b=>b.projectId===auto.id);assert.ok(batch);assert.notEqual(batch.projectId,p.id);assert.equal(batch.snapshot.explorationPending,false);
  p=await api(`/api/projects/${p.id}`,'PUT',{...p,executionMode:'confirm'});
  const multi=await api('/api/projects','POST',{...p,multiSku:true,skus:[{id:'a',name:'杯款',assetIds:[image.id]}],executionMode:'auto'},201);
  const multiNext=await api(`/api/projects/${multi.id}/explore`,'POST',{requestId:'exploration-request-multi',updatedAt:multi.updatedAt},201);assert.equal(multiNext.executionMode,'confirm');assert.equal(multiNext.skus[0].id,'a');
  const failed=await api(`/api/projects/${p.id}/explore`,'POST',{requestId:'exploration-request-failed',updatedAt:p.updatedAt},201);bad=true;
  await api(`/api/projects/${failed.id}/plan`,'POST',{},400);assert.equal((await api(`/api/projects/${failed.id}`)).planningStatus,'failed');assert.deepEqual((await api(`/api/projects/${p.id}`)).cards,oldCards);
 }finally{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}mock.closeAllConnections();await new Promise(r=>mock.close(r));await rm(dir,{recursive:true,force:true});}
});
