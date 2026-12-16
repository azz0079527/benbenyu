import {confirmReason,mockPlanning} from './helpers/billing-planning.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {FEATURES} from '../lib/management.mjs';
import {createSetsLab,labCopy,labGate} from '../lib/sets-lab.mjs';
import {readFile} from 'node:fs/promises';
import {galleryFields,presetPlan,structuredPlan} from '../lib/gallery.mjs';
import {png as rasterPng} from './helpers/raster.mjs';

test('原套图预设与真实策划来源仍分别是 demo/quick 和 ai',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
 const p={kind:'sets',assetIds:['product'],brief:'商品资料',ratio:'1:1',quality:'high',...galleryFields({kind:'sets',assetIds:['product'],planningMode:'free',executionMode:'confirm',freeTypes:[{typeId:'poster',count:1}]},{},config)};
 assert.equal(presetPlan(p,config).cards[0].taskSource,'demo');
 assert.equal(presetPlan({...p,executionMode:'quick'},config).cards[0].taskSource,'quick');
 const result=structuredPlan({globalVisualDirection:'柔光',items:[{name:'海报',role:'展示外形',prompt:'保留外形',referenceImageNumbers:[1]}]},p,config);
 assert.equal(result.cards[0].taskSource,'ai');
});

test('锁定文案缺字段、白底有字被拒绝；主图新结果未确认不可复用旧确认',()=>{
 assert.throws(()=>labCopy({lockedCopy:{headline:''}},{}),/完整/);
 assert.throws(()=>labCopy({lockedCopy:{headline:'续航999小时',sellingLine:'',paramText:''}},{setsConfirmation:'容量500ml'}),/未确认的数值/);
 assert.throws(()=>labCopy({typeId:'white',lockedCopy:{headline:'广告',sellingLine:'',paramText:''}},{}),/留空/);
 assert.throws(()=>labCopy({lockedCopy:{headline:'广告',sellingLine:'',paramText:''}},{language:'无文案'}),/留空/);
 const p={id:'p',cards:[{id:'main',selected:true,outputKind:'main',imageConfirmed:true,confirmedJobId:'old'}]};
 assert.throws(()=>labGate(p,[{outputKind:'detail'}],[{id:'new',projectId:'p',cardId:'main',status:'succeeded'},{id:'old',projectId:'p',cardId:'main',status:'succeeded'}]),/先生成并确认/);
});

test('模型返回后缓存写入失败，不消费预扣且退款；无落盘结果不可复用',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url))),records=new Map(),reservations=new Map();let failWrite=false,sequence=0;
 const store={transaction:fn=>fn(),get:(k,id)=>structuredClone(records.get(k+':'+id)),list:k=>[...records.entries()].filter(([id])=>id.startsWith(k+':')).map(([,v])=>structuredClone(v)),put(k,v){if(failWrite&&v.planningSteps)throw Error('模拟写入失败');records.set(k+':'+v.id,structuredClone(v));return v;}};
 const management={store:{get:(_k,id)=>reservations.get(id)},reserve(){const r={id:String(++sequence),status:'reserved',pricing:{model:'mock'}};reservations.set(r.id,r);return r;},settle(id,success){reservations.get(id).status=success?'consumed':'refunded';},costs:{run:(_meta,fn)=>fn()}};
 const ctx={textReservations:[]},req={method:'POST',actor:{id:'user'}},res={destroyed:false};
 const lab=createSetsLab({store,config,cfg:()=>({textModel:'mock'}),management,context:{getStore:()=>ctx},rawTextPlan:async()=>({direction:'策略'}),find:(k,id)=>store.get(k,id),body:async r=>r.data||{},json:()=>{},work:()=>{},requireLive:()=>{},research:async()=>null});
 const p=lab.normalize({kind:'setsLab',researchEnabled:false,freeTypes:[{typeId:'poster',count:1}]});store.put('projects',p);failWrite=true;
 await assert.rejects(lab.handle(req,res,'/api/sets-lab/projects/'+p.id+'/plan'),/模拟写入失败/);
 assert.equal(reservations.get('1').status,'refunded');assert.equal(store.get('projects',p.id).planningSteps,undefined);
 assert.equal(store.get('projects',p.id).planningStatus,'failed');
});

test('实验版：隔离、事实边界、分步结算缓存、锁字、主图门槛及原版行为',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-lab-'));let child,base,cookie,textCalls=0,failCards=true,failImage=false,confirmedCapacity='500ml';
 const prompts=[],png=rasterPng(1024,1024).toString('base64');let responsePng=png;
 const mock=http.createServer(async(req,res)=>{
  let raw='';for await(const b of req)raw+=b;res.setHeader('Content-Type','application/json');
  if(req.url.includes('chat/completions')){textCalls++;const prompt=JSON.parse(raw).messages[1].content[0].text;prompts.push(prompt);
   if(prompt.includes('本次只生成电商套图策略文案')||prompt.includes('固定任务槽位：'))return mockPlanning(raw,res);
   if(prompt.startsWith('按顺序')&&failCards){res.writeHead(503);res.end('{}');return;}
   const out=prompt.startsWith('按顺序')?{globalVisualDirection:'自然清晰',cards:[{description:'主图主题',lockedCopy:{headline:'树皮纹啤酒杯',sellingLine:'',paramText:''}},{description:'参数排版',lockedCopy:{headline:'规格参数',sellingLine:'',paramText:confirmedCapacity+'；尺寸为手工测量，以实物为准'}}]}:{direction:'购买旅程',journey:'认识到了解',materials:'商品图'};
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));
  }else{res.writeHead(failImage?503:200);res.end(JSON.stringify(failImage?{}:{data:[{b64_json:responsePng}]}));}
 });
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'test',AI_TEXT_MODEL:'mock-text',AI_IMAGE_MODEL:'mock-image',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
  base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  async function call(route,method='GET',data,status=200){const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},...(data?{body:JSON.stringify(data)}:{})});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));cookie??=r.headers.get('set-cookie')?.split(';')[0];return out;}
  const admin=await call('/api/auth/setup','POST',{username:'admin',password:'Local-test-938!'},201);
  await call(`/api/admin/users/${admin.user.id}/points`,'POST',{amount:200,reason:'测试',requestId:crypto.randomUUID()});
  await call('/api/admin/prices','POST',{prices:{...Object.fromEntries(FEATURES.map(f=>[f.key,0])),text_plan:3,image_sets:15}});
  const asset=await call('/api/assets','POST',{name:'cup.png',data:'data:image/png;base64,'+png},201);
  const spec=await call('/api/assets','POST',{name:'spec.png',data:'data:image/png;base64,'+Buffer.concat([Buffer.from(png,'base64'),Buffer.from('spec')]).toString('base64')},201);
  const settings={product:'啤酒杯',assetIds:[asset.id,spec.id],assetPurposes:{[spec.id]:'spec'},planningMode:'free',freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}],researchEnabled:false,visualReviewEnabled:false,mode:'live',platform:'抖音电商'};
  let original=await call('/api/projects','POST',{...settings,kind:'sets',executionMode:'auto',textMode:'demo',language:'无文案',evidenceSellingPoints:'杯身透明',brief:'2. 核心卖点\n杯身透明'},201);
  const baseline=JSON.stringify(original);
  let p=await call('/api/sets-lab/projects','POST',{...settings,kind:'setsLab',setsConfirmation:'容量500ml',brief:'推测食品级999小时',material:'玻璃',temperatureRange:'0~60℃'},201);
  const url='/api/sets-lab/projects/'+p.id;
  assert.equal(p.executionMode,'confirm');
  await call('/api/sets-lab/projects/'+original.id,'PUT',original,400);
  await call('/api/projects/'+p.id,'PUT',{...p,kind:'sets'},400);
  await call('/api/projects','POST',{...p,kind:'setsLab'},400);
  await call(url+'/plan','POST',{},500);
  assert.equal(textCalls,2);let current=await call(url);assert.equal(current.planningStatus,'failed');assert.ok(current.planningSteps.strategy.result);
  let wallet=(await call('/api/account/summary')).wallet;assert.equal(wallet.totalSpent,3);assert.equal(wallet.reserved,0);
  failCards=false;p=await call(url+'/plan','POST',{});assert.equal(textCalls,3);assert.equal(p.planningStatus,'ready');assert.equal(p.cards.length,2);assert.equal(p.setsConfirmation,'容量500ml');
  assert.ok(p.cards.every(c=>c.taskSource==='ai'));
  const quick=await call('/api/sets-lab/projects','POST',{...settings,kind:'setsLab',executionMode:'quick'},201),callsBeforeQuick=textCalls;
  const quickPlan=await call('/api/sets-lab/projects/'+quick.id+'/plan','POST',{});
  assert.equal(quickPlan.planningStatus,'ready');assert.ok(quickPlan.cards.every(c=>c.taskSource==='quick'));assert.equal(textCalls,callsBeforeQuick);
  assert.ok(prompts[0].includes('"facts":{"setsConfirmation":"容量500ml"'));assert.ok(prompts[0].includes('"suggestions":"推测食品级999小时"'));
  wallet=(await call('/api/account/summary')).wallet;assert.equal(wallet.totalSpent,6);
  await call(url+'/generate','POST',{cardIds:[p.cards[0].id]},400);
  p.cards.forEach(c=>c.copyLocked=true);p=await call(url,'PUT',p);
  assert.match(p.cards[1].lockedCopy.paramText,/尺寸为手工测量，以实物为准/);
  const estimate=await call(url+'/estimate','POST',{});assert.equal(estimate.expected,30);
  await call(url+'/generate','POST',{cardIds:[p.cards[1].id]},409);
  const before=await call('/api/state'),balance=(await call('/api/account/summary')).wallet.balance;
  await call(`/api/admin/users/${admin.user.id}/points`,'POST',{amount:10-balance,reason:'不足测试',requestId:crypto.randomUUID()});
  const insufficient=await call(url+'/generate','POST',{cardIds:[p.cards[0].id]},402);assert.match(insufficient.error,/需要 15 积分，可用 10 积分，还差 5 积分/);
  assert.deepEqual((await call('/api/state')).jobs,before.jobs);assert.deepEqual((await call('/api/state')).batches,before.batches);
  await call(`/api/admin/users/${admin.user.id}/points`,'POST',{amount:balance-10,reason:'恢复测试余额',requestId:crypto.randomUUID()});
  async function waitJobs(batch){for(let i=0;i<120;i++){const s=await call('/api/state'),j=s.jobs.filter(j=>j.batchId===batch);if(j.length&&j.every(j=>['failed','succeeded'].includes(j.status)))return j;await new Promise(r=>setTimeout(r,25));}throw Error('生成超时');}
  const main=await call(url+'/generate','POST',{cardIds:[p.cards[0].id]},202);const [job]=await waitJobs(main.batchId);
  assert.equal(job.status,'succeeded');assert.ok(job.prompt.includes('标题纯文字、背景自然干净'));assert.ok(!job.prompt.includes('999小时'));assert.ok(job.prompt.includes('树皮纹啤酒杯'));
  assert.deepEqual(job.assetIds,[asset.id]);
  assert.equal(job.dimensionCheck.status,'passed');
  p=await call(url+'/confirm-image','POST',{jobId:job.id});assert.equal(p.cards[0].imageConfirmed,true);
  failImage=true;const detail=await call(url+'/generate','POST',{cardIds:[p.cards[1].id]},202);const [failed]=await waitJobs(detail.batchId);assert.equal(failed.status,'failed');
  wallet=(await call('/api/account/summary')).wallet;assert.equal(wallet.totalSpent,21);assert.equal(wallet.reserved,0);
  failImage=false;await call('/api/jobs/'+failed.id+'/retry','POST',{},202);assert.equal((await waitJobs(detail.batchId))[0].status,'succeeded');
  assert.equal((await call('/api/account/summary')).wallet.totalSpent,36);
  responsePng=rasterPng(1254,1254).toString('base64');
  const secondMain=await call(url+'/generate','POST',{cardIds:[p.cards[0].id]},202);const [mismatch]=await waitJobs(secondMain.batchId);
  assert.equal(mismatch.status,'succeeded');assert.equal(mismatch.dimensionCheck.status,'mismatch');
  assert.equal(mismatch.dimensionCheck.width,1254);assert.equal(mismatch.dimensionCheck.height,1254);
  const image=await fetch(base+'/files/'+mismatch.resultId,{headers:{cookie}});assert.deepEqual(Buffer.from(await image.arrayBuffer()),Buffer.from(responsePng,'base64'));
  const saved=(await call('/api/state')).assets.find(a=>a.id===mismatch.resultId);assert.deepEqual(saved.dimensionCheck,mismatch.dimensionCheck);
  await call(url+'/confirm-image','POST',{jobId:mismatch.id},409);
  assert.equal((await call(url)).cards[0].imageConfirmed,false);
  wallet=(await call('/api/account/summary')).wallet;assert.equal(wallet.totalSpent,51);assert.equal(wallet.reserved,0);
  await call(url+'/confirm-image','POST',{jobId:job.id},400);
  await call(url+'/generate','POST',{cardIds:[p.cards[1].id]},409);
  p=await call(url);p.setsConfirmation='容量600ml';p=await call(url,'PUT',p);assert.equal(p.cards[0].copyLocked,false);assert.equal(p.cards[0].imageConfirmed,false);
  confirmedCapacity='600ml';p=await call(url+'/plan','POST',{});assert.equal(textCalls,5);
  assert.equal(JSON.stringify((await call('/api/state')).projects.find(x=>x.id===original.id)),baseline);
  original=await confirmReason(call,original);
  original=await call('/api/projects/'+original.id+'/plan','POST',{});assert.equal(original.kind,'sets');
  assert.equal((await call('/api/state')).jobs.filter(j=>j.projectId===original.id).length,0);
  await call('/api/projects/'+original.id+'/generate','POST',{updatedAt:original.updatedAt,cardIds:original.cards.map(c=>c.id)},202);
  const originalJobs=(await call('/api/state')).jobs.filter(j=>j.projectId===original.id);assert.equal(originalJobs.length,2);assert.equal(original.executionMode,'auto');
  const originalDone=await waitJobs(originalJobs[0].batchId);
  assert.ok(originalDone.every(j=>j.status==='succeeded'&&!j.dimensionCheck));
  const originalAssets=(await call('/api/state')).assets.filter(a=>originalDone.some(j=>j.resultId===a.id));
  assert.equal(originalAssets.length,2);assert.ok(originalAssets.every(a=>!a.dimensionCheck));
 }finally{
  if(child?.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});mock.closeAllConnections();await new Promise(r=>mock.close(r));
  assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-lab-'));await rm(dir,{recursive:true,force:true});
 }
});

