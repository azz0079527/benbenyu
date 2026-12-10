import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {authenticatedFetch} from './helpers/authenticated-fetch.mjs';
import {marketingReviewPrompt,applyMarketingReview,isMarketingTask,mayReviewMarketing} from '../lib/marketing-review.mjs';
const p={kind:'sets',assetIds:['a'],language:'无文案',product:'紫脚杯',brief:'透明杯身',style:'空杯，禁止花束',platform:'小红书',globalVisualDirection:'庆祝主题，暖白桌面',cards:[{id:'m',title:'营销图',typeId:'poster',cateName:'营销主图海报',description:'庆祝',prompt:'白色桌面直立杯子加庆祝标题',referenceAssetIds:['a'],skuIds:['s'],size:'2048x2048',quality:'high'},{id:'s',title:'场景图',cateName:'场景主图',prompt:'晚餐准备入座',referenceAssetIds:['a']}]};
test('一次营销审核只重写指定任务，保留参数和其他任务；非法审核不能污染方案',()=>{
 const original=structuredClone(p),result=applyMarketingReview(p,{items:[{id:'m',status:'rewrite',reason:'主题只在标题中，改用主题光影',description:'紫色光影表达庆祝',prompt:'紫色背景、真实空杯，轮廓清楚，无文字，不加入花束'}]});
 assert.deepEqual(p,original);assert.deepEqual(result.cards[1],p.cards[1]);
 for(const key of ['id','typeId','referenceAssetIds','skuIds','size','quality'])assert.deepEqual(result.cards[0][key],p.cards[0][key]);
 assert.equal(result.marketingReview.checks[0].status,'rewrite');
 const pass=applyMarketingReview(p,{items:[{id:'m',status:'pass',reason:'视觉主题成立',prompt:'不应采用的篡改'}]});assert.deepEqual(pass.cards,p.cards);
 for(const items of [[],[{id:'s',status:'rewrite',reason:'错任务',description:'x',prompt:'x'}],[{id:'m',status:'rewrite',reason:'x',description:'x',prompt:p.cards[0].prompt}],[{id:'m',status:'rewrite',reason:'x',description:'x',prompt:''}]])assert.throws(()=>applyMarketingReview(p,{items}),/原方案保留/);
 const prompt=marketingReviewPrompt(p,p,{cardId:'m',improve:true});assert.match(prompt,/旧执行手法，不是用户要求/);assert.match(prompt,/空杯，禁止花束/);assert.match(prompt,/无文案时不添加/);assert.match(prompt,/只返回JSON/);
 assert.equal(marketingReviewPrompt({...p,kind:'sets'},{cards:[p.cards[1]]}),'');
 assert.equal(isMarketingTask({typeId:'custom',cateName:'营销海报'}),false);
 assert.equal(mayReviewMarketing({kind:'sets',planningMode:'smart'}),true);
 assert.equal(mayReviewMarketing({kind:'sets',planningMode:'free',freeTypes:[{typeId:'specs'}]}),false);
});

test('单图优化接口只保存目标卡片；过期请求、坏结果保留现场且不提交生图',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'marketing-review-'));let child,calls=0,bad=false;const responses=[],requests=[];
 const mock=http.createServer(async(req,res)=>{
  try{
  let raw='';for await(const b of req)raw+=b;calls++;
  const user=JSON.parse(raw).messages.find(message=>message.role==='user');
  const prompt=user.content.find(part=>part.type==='text').text;
  assert.match(prompt,/headline、subheadline、paramText 是独立文案的返回位置/);
  assert.match(prompt,/只描述文字区位置、层级和排版，不重复文案原文/);
  const packet=prompt.split('\n').map(line=>{try{return JSON.parse(line);}catch{return null;}}).find(value=>Array.isArray(value?.targets));
  assert.ok(packet,'请求须包含当前独立文案资料包');assert.equal(packet.targets.length,1);
  const task=packet.targets[0];requests.push(task);
  const item={id:task.id,status:'rewrite',reason:'用主题光影代替普通摆拍',headline:task.locked?'通透杯身映酒色':'为小聚添一抹紫',subheadline:task.locked?'淡紫杯脚柔和撞色':'淡紫杯脚衬托酒色',paramText:task.locked?task.copy.paramText:'材质：玻璃',description:'商品主题光影',prompt:'完整商品与有层次的主题色光影，真实比例；左侧文字区分主副两级排版'};
  if(task.locked){item.description='不应采用的新构图';item.prompt='不应采用的新画面提示词';}
  const out=bad?{items:[]}:{items:[item]};responses.push(out);
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(out)}}]}));
  }catch(error){res.statusCode=500;res.end(JSON.stringify({error:error.message}));}
 });
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_TEXT_REQUESTS:'1',ALLOW_MODEL_REQUESTS:'0',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'mock',AI_TEXT_MODEL:'mock'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  async function api(route,method='GET',body,status=200){const r=await authenticatedFetch(base+route,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;}
  const image=await api('/api/assets','POST',{name:'杯.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='},201);
  let project=await api('/api/projects','POST',{kind:'sets',product:'杯',confirmedSpecs:[{label:'材质',value:'玻璃'}],assetIds:[image.id],planningMode:'free',freeTypes:[{id:'m',typeId:'poster',count:1},{id:'s',typeId:'scene',count:1}],researchEnabled:false,visualReviewEnabled:false,textMode:'demo',mode:'demo',executionMode:'confirm'},201);
  project=await api(`/api/projects/${project.id}/plan`,'POST',{});assert.equal(calls,0);
  const original=structuredClone(project),request={cardId:project.cards[0].id,updatedAt:project.updatedAt};
  const reviewed=await api(`/api/projects/${project.id}/review-marketing`,'POST',request);
  assert.equal(calls,1);assert.equal(requests[0].locked,false);
  const first=responses[0].items[0];assert.ok(!Object.hasOwn(first,'lockedCopy'));
  assert.deepEqual(reviewed.cards[0].lockedCopy,{headline:first.headline,subheadline:first.subheadline,paramText:first.paramText});
  assert.equal(reviewed.cards[0].prompt,first.prompt);assert.equal(reviewed.cards[0].description,first.description);
  for(const value of Object.values(reviewed.cards[0].lockedCopy))assert.ok(!reviewed.cards[0].prompt.includes(value));
  assert.deepEqual(reviewed.cards[1],original.cards[1]);
  await api(`/api/projects/${project.id}/review-marketing`,'POST',request,409);assert.equal(calls,1);
  await api(`/api/projects/${project.id}/review-marketing`,'POST',{cardId:reviewed.cards[1].id,updatedAt:reviewed.updatedAt},400);assert.equal(calls,1);
  const locked=await api(`/api/projects/${project.id}/lock-copy`,'POST',{cardId:reviewed.cards[0].id,updatedAt:reviewed.updatedAt});assert.equal(calls,1);
  assert.equal(locked.cards[0].copyLocked,true);
  const lockedReviewed=await api(`/api/projects/${project.id}/review-marketing`,'POST',{cardId:locked.cards[0].id,updatedAt:locked.updatedAt});
  assert.equal(calls,2);assert.equal(requests[1].locked,true);
  const second=responses[1].items[0];assert.ok(!Object.hasOwn(second,'lockedCopy'));
  assert.deepEqual(lockedReviewed.cards[0].lockedCopy,{headline:second.headline,subheadline:second.subheadline,paramText:locked.cards[0].lockedCopy.paramText});
  for(const key of ['description','prompt'])assert.equal(lockedReviewed.cards[0][key],locked.cards[0][key]);
  assert.deepEqual(lockedReviewed.cards[1],locked.cards[1]);
  for(const value of Object.values(lockedReviewed.cards[0].lockedCopy))assert.ok(!lockedReviewed.cards[0].prompt.includes(value));
  bad=true;await api(`/api/projects/${project.id}/review-marketing`,'POST',{cardId:lockedReviewed.cards[0].id,updatedAt:lockedReviewed.updatedAt},400);assert.equal(calls,3);
  const saved=await api(`/api/projects/${project.id}`);assert.deepEqual(saved.cards,lockedReviewed.cards);assert.equal(saved.updatedAt,lockedReviewed.updatedAt);
  assert.equal((await api('/api/state')).jobs.length,0);
 }finally{
  if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}
  mock.closeAllConnections();await new Promise(r=>mock.close(r));
  assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('marketing-review-'));await rm(dir,{recursive:true,force:true});
 }
});
