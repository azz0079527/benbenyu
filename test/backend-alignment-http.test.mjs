import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {authenticatedFetch as fetch} from './helpers/authenticated-fetch.mjs';
import {purchaseStrategyFixture,commercialVisualFixture} from './helpers/creative-strategy.mjs';

test('普通套图真实HTTP流程使用两个模型接口，校验响应并复用已付策略',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'sets-alignment-http-'));let child,fail=true,planLabel='',badStrategySource=false,badStrategySpec=false;
 const calls=[];let modelStarted,releaseModel;let holdTool='strategy';
 const started=new Promise(r=>{modelStarted=r;});const released=new Promise(r=>{releaseModel=r;});
 const mocks=['strategy','plan','visual'].map(tool=>http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);calls.push({tool,body});
  if(tool===holdTool){modelStarted();await released;}
  res.setHeader('Content-Type','application/json');
  const prompt=body.messages[1].content.find(c=>c.type==='text').text;
  const principles={purpose:'展示杯身',scenes:'纯色台面',props:'无装饰',lighting:'侧方柔光',camera:'平视',visibleParts:'完整杯身'};
  let photoOutput;
  if(prompt.startsWith('为普通电商套图生成全套拍摄原则'))photoOutput={principles};
  if(prompt.startsWith('为普通电商套图一次完成任务分配')){
    const slots=JSON.parse(prompt.split('固定任务槽位：')[1].split('\n')[0]);
    photoOutput={tasks:slots.map(s=>({id:s.id,purpose:s.purpose||'呈现杯身',scene:principles.scenes,props:[],lighting:principles.lighting,camera:principles.camera,visibleParts:principles.visibleParts}))};
  }
  if(tool==='plan'&&!photoOutput&&fail){res.writeHead(400);res.end(JSON.stringify({error:{message:'fixture failure'}}));return;}
  const visual={styleDirections:['色彩呼应','轮廓对照','餐桌叙事'].map((title,i)=>({title,theme:['清新餐桌','光线勾边','相聚时光'][i],visualHook:['原色对比','透光边缘','分享餐盘'][i],concept:'呈现商品特点',palette:'保留商品原色',lighting:'柔光',typography:'简洁',sceneComposition:'自然构图'}))};
  const output=photoOutput??(tool==='strategy'?{creativeStrategy:purchaseStrategyFixture()}:tool==='visual'?visual:{...commercialVisualFixture(),globalVisualDirection:'统一商品外观与柔和侧光',items:[{taskId:'T1',photography:{scene:principles.scenes,props:[],lighting:principles.lighting,camera:principles.camera,visibleParts:principles.visibleParts},name:'商品主图',role:JSON.parse(prompt.split('只返回JSON：')[1].split('。以上为本次')[0]).items[0].role,prompt:'保留真实杯身，以柔和侧光呈现透明质感'+planLabel,lockedCopy:{headline:'透明杯身',subheadline:'呈现杯具本色',paramText:''},imgRatio:'1:1',referenceImageNumbers:[1]}]});
  if(tool==='strategy'){
   output.creativeStrategy.uncertainties=Array.from({length:7},(_,i)=>({text:'待核对事项 '+(i+1),directionIds:['a'],impact:'会改变外观购买理由的适用性'}));
   if(badStrategySource)output.creativeStrategy.directions[1].basis=['not-a-source'];
   if(badStrategySpec)output.creativeStrategy.directions[1].tradeoff='重量为545G';
  }
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}],usage:{prompt_tokens:13,completion_tokens:17}}));
 }));
 try{
  await Promise.all(mocks.map(s=>new Promise(r=>s.listen(0,'127.0.0.1',r))));
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,STUDIO_STORAGE_KEY:randomBytes(32).toString('base64'),ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0',ALLOW_BROWSER_API_KEY_ENTRY:'1',AI_BASE_URL:'',AI_API_KEY:'',AI_TEXT_MODEL:'',AI_IMAGE_MODEL:'',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},windowsHide:true,stdio:['ignore','pipe','pipe']});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);reject(Error('服务退出 '+code));});});
  const api=async(route,method='GET',body,status=200)=>{const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const out=await r.json();assert.equal(r.status,status,JSON.stringify(out));return out;};
  await api('/api/state');
  const {prices}=await api('/api/admin/overview');
  await api('/api/admin/prices','POST',{prices:{...prices,text_visual_direction:0}});
  for(const [i,tool] of ['strategy','plan','visual'].entries())await api('/api/settings/models','POST',{type:'text',model:i===1?'doubao-seed-2-1-lite-260915':'doubao-seed-2-1-pro-260915',name:tool,enabled:true,baseUrl:`http://127.0.0.1:${mocks[i].address().port}/v1`,apiKey:'fixture-'+tool,reasoningEffort:i===1?'minimal':'high',toolChanges:[{id:tool,assigned:true}]});
  await api('/api/settings/services','POST',{textServiceEnabled:true,imageServiceEnabled:false,acknowledgeCost:true});
  const config=await api('/api/settings/tools');
  const tools=Object.fromEntries(config.tools.map(t=>[t.id,{modelId:t.modelId||'',model:t.model||'',maxOutputTokens:t.id==='strategy'?101:t.id==='plan'?202:null}]));
  await api('/api/settings/tools','POST',{tools});
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
  const asset=await api('/api/assets','POST',{name:'商品.png',data:'data:image/png;base64,'+png},201);
  const p=await api('/api/projects','POST',{kind:'sets',product:'透明杯',brief:'1. 产品名称\n带把透明杯\n\n2. 核心卖点\n透亮杯身便于观察饮品\n\n3. 适用人群\n建议：喜爱雅致餐桌的待客人\n\n4. 期望场景\n建议：朋友小聚盛放果茶\n\n5. 具体参数\n容量：380 mL\n\n资料核对提醒\n尺寸读数不清\n\n6. 目标平台及平台风格\n移动端首屏使用淡紫色配色与居中构图',assetIds:[asset.id],textMode:'live',mode:'demo',researchEnabled:true,researchLinks:'invalid obsolete link',visualReviewEnabled:false,planningMode:'free',freeTypes:[{typeId:'white',count:1}],executionMode:'confirm'},201);
  assert.equal(p.researchEnabled,false);assert.equal(p.researchLinks,'');
  const route='/api/projects/'+p.id;
  const prompt=tool=>JSON.stringify(calls.filter(c=>c.tool===tool).at(-1).body.messages);
  assert.equal(p.purchaseAudience,null);
  await api(`/api/projects/${p.id}/plan`,'POST',{},409);
  await api(`/api/projects/${p.id}/visual`,'POST',{},409);
  assert.equal(calls.length,0);
  const pendingStrategy=api(`/api/projects/${p.id}/strategy`,'POST',{updatedAt:p.updatedAt});
  await started;await api(`/api/projects/${p.id}`,'PUT',{...p,name:'生成中只修改企划名称'});releaseModel();holdTool=null;
  const strategy=await pendingStrategy;
  assert.equal(strategy.setsStrategy.selectedId,null);
  assert.equal(strategy.setsStrategy.result.uncertainties.length,7);
  assert.equal(strategy.setsStrategy.result.uncertainties[6].text,'待核对事项 7');
  assert.equal(strategy.setsStrategy.result.version,2);
  assert.equal(Object.hasOwn(strategy.setsStrategy.result,'evidence'),false);
  assert.deepEqual(strategy.setsStrategy.result.directions[0].basis,['透亮杯身便于观察饮品']);
  assert.deepEqual(Object.keys(strategy.setsStrategy.result.directions[0]),['id','motivation','basis','occasion','tradeoff']);
  assert.doesNotMatch(prompt('strategy'),/精致妈妈|新锐白领/);
  for(const value of ['带把透明杯','透亮杯身便于观察饮品','380 mL','尺寸读数不清'])assert.ok(prompt('strategy').includes(value));
  assert.doesNotMatch(prompt('strategy'),/喜爱雅致餐桌的待客人|目标平台及平台风格|移动端首屏|淡紫色配色|居中构图|其他已提供规格文字：|已指定传播主题：/);
  assert.ok(prompt('strategy').includes('朋友小聚盛放果茶'));
  assert.equal(strategy.brief,p.brief);
  assert.equal(calls[0].body.messages[1].content.filter(c=>c.type==='image_url').length,1);
  const resaved=await api(`/api/projects/${p.id}`,'PUT',{...strategy,name:'只修改企划名称'});
  assert.deepEqual(resaved.setsStrategy,strategy.setsStrategy);
  const chosen=await api(`/api/projects/${p.id}/select-strategy`,'POST',{updatedAt:resaved.updatedAt,selectedId:'b'});
  await api(`/api/projects/${p.id}/plan`,'POST',{},409);
  const {project:visual}=await api(`/api/projects/${p.id}/visual`,'POST',{});
  assert.equal(visual.styleDirections.length,3);
  assert.doesNotMatch(prompt('visual'),/适用人群|喜爱雅致餐桌的待客人|移动端首屏/);
  assert.match(prompt('visual'),/朋友小聚盛放果茶/);
  assert.match(prompt('visual'),/用户未选购买人群，本轮不设人群约束/);
  assert.equal(visual.brief,p.brief);
  assert.match(JSON.stringify(calls.at(-1).body.messages),/三个方向都必须服务同一个购买动机/);
  assert.match(JSON.stringify(calls.at(-1).body.messages),/为招待朋友准备协调杯具/);
  await api(`/api/projects/${p.id}`,'PUT',{...visual,selectedStyleDirectionId:visual.styleDirections[0].directionUid});
  await api(`/api/projects/${p.id}/plan`,'POST',{},500);
  assert.equal(calls.filter(c=>c.tool==='strategy').length,1);
  fail=false;const result=await api(`/api/projects/${p.id}/plan`,'POST',{});
  assert.equal(calls.filter(c=>c.tool==='strategy').length,1);assert.equal(result.planSource,'ai');assert.ok(result.cards.length);assert.equal(result.creativeStrategy.selectedId,'b');
  assert.equal(calls[0].body.max_tokens,101);assert.equal(calls[0].body.reasoning_effort,'high');
  assert.equal(calls.at(-1).body.max_tokens,202);assert.equal(calls.at(-1).body.reasoning_effort,'minimal');
  const beforeEdit=calls.length;
  const styleOnly=await api(route,'PUT',{...result,style:'大面积留白'});
  assert.deepEqual(styleOnly.setsStrategy,result.setsStrategy);
  assert.equal(styleOnly.setsVisualNeedsReview,true);
  assert.equal(styleOnly.setsPlanNeedsReview,true);
  assert.equal(calls.length,beforeEdit);
  for(const purchaseAudience of [{secondaryId:'mothers'},{primaryId:'mothers',secondaryId:'mothers'},{primaryId:'unknown'}]){
    await api(route,'PUT',{...styleOnly,purchaseAudience},400);
  }
  const purchaseAudience={primaryId:'mothers',secondaryId:'white-collar'};
  const changed=await api(route,'PUT',{...styleOnly,purchaseAudience,userRequirements:'保留杯身原色'});
  assert.deepEqual(changed.purchaseAudience,purchaseAudience);
  function assertStale(snapshot,previous){
    assert.equal(snapshot.setsStrategy.needsReview,true);
    assert.equal(snapshot.setsVisualNeedsReview,true);
    assert.equal(snapshot.setsPlanNeedsReview,true);
    assert.deepEqual(snapshot.setsStrategy.result,previous.setsStrategy.result);
    assert.deepEqual(snapshot.styleDirections,previous.styleDirections);
    assert.deepEqual(snapshot.cards.map(c=>c.prompt),previous.cards.map(c=>c.prompt));
  }
  assertStale(changed,result);
  await api(`/api/projects/${p.id}/select-strategy`,'POST',{updatedAt:changed.updatedAt,selectedId:'a'},409);
  await api(route+'/generate','POST',{updatedAt:changed.updatedAt},409);
  await api(route+'/visual','POST',{},409);
  await api(route+'/plan','POST',{},409);
  assert.equal(calls.length,beforeEdit);
  const refreshed=await api(route+'/strategy','POST',{updatedAt:changed.updatedAt});
  assert.match(prompt('strategy'),/精致妈妈.*新锐白领/);
  assert.match(prompt('strategy'),/家庭消费中的重要购买决策者/);
  assert.match(prompt('strategy'),/保留杯身原色/);
  assert.doesNotMatch(prompt('strategy'),/主人群互斥|同一套素材的主人群|客单价最高|喜爱雅致餐桌的待客人|移动端首屏/);
  assert.doesNotMatch(prompt('strategy'),/陈设按产品调整|母婴育儿科普|母婴级个护/);
  await api(route+'/select-strategy','POST',{updatedAt:refreshed.updatedAt,selectedId:'b'});
  const secondVisual=(await api(route+'/visual','POST',{})).project;
  assert.equal(secondVisual.brief,p.brief);
  assert.doesNotMatch(prompt('visual'),/适用人群|喜爱雅致餐桌的待客人|移动端首屏/);
  assert.match(prompt('visual'),/朋友小聚盛放果茶/);
  assert.match(prompt('visual'),/精致妈妈.*新锐白领/);
  assert.match(prompt('visual'),/陈设按产品调整/);
  assert.doesNotMatch(prompt('visual'),/家庭消费中的重要购买决策者|母婴育儿科普|母婴级个护/);
  await api(route,'PUT',{...secondVisual,selectedStyleDirectionId:secondVisual.styleDirections[0].directionUid});
  planLabel='，画面面向 Ｚ 世代';
  const rejected=await api(route+'/plan','POST',{},400);
  assert.match(rejected.error,/直接人群标签/);
  assert.equal((await api(route)).setsPlanNeedsReview,true);
  planLabel='';
  const updated=await api(route+'/plan','POST',{});
  assert.equal(updated.setsPlanNeedsReview,false);
  const beforeClear=calls.length;
  const cleared=await api(route,'PUT',{...updated,purchaseAudience:null});
  assert.equal(cleared.purchaseAudience,null);
  assertStale(cleared,updated);
  assert.equal(calls.length,beforeClear);
  const withoutAudience=await api(route+'/strategy','POST',{updatedAt:cleared.updatedAt});
  assert.doesNotMatch(prompt('strategy'),/精致妈妈|新锐白领/);
  await api(route+'/select-strategy','POST',{updatedAt:withoutAudience.updatedAt,selectedId:'b'});
  const genericVisual=(await api(route+'/visual','POST',{})).project;
  assert.doesNotMatch(prompt('visual'),/精致妈妈|新锐白领/);
  assert.doesNotMatch(prompt('visual'),/适用人群|喜爱雅致餐桌的待客人|移动端首屏/);
  assert.match(prompt('visual'),/用户未选购买人群，本轮不设人群约束/);
  assert.match(prompt('visual'),/朋友小聚盛放果茶/);
  assert.equal(genericVisual.brief,p.brief);
  await api(route,'PUT',{...genericVisual,selectedStyleDirectionId:genericVisual.styleDirections[0].directionUid});
  const genericPlan=await api(route+'/plan','POST',{});
  const beforeFacts=calls.length;
  const factEdit=await api(route,'PUT',{...genericPlan,product:'长柄透明杯',brief:genericPlan.brief.replace('380 mL','350 mL')});
  assertStale(factEdit,genericPlan);
  assert.equal(calls.length,beforeFacts);
  badStrategySource=true;
  const invalidStrategy=await api(route+'/strategy','POST',{updatedAt:factEdit.updatedAt},400);
  assert.equal(invalidStrategy.error,'第 2 个方向的第 1 条依据引用了无效的简报来源编号。请重试。');
  assertStale(await api(route),genericPlan);
  const db=new DatabaseSync(path.join(dir,'studio.sqlite'),{readOnly:true});
  try{
    const reservations=db.prepare('SELECT body FROM records WHERE kind=?').all('pointReservations').map(row=>JSON.parse(row.body));
    const rejected=reservations.find(row=>row.reference.startsWith(p.id+':strategy:')&&row.status==='refunded');
    assert.equal(rejected?.failure.message,invalidStrategy.error);
  }finally{db.close();}
  badStrategySource=false;badStrategySpec=true;
  const changedSpec=await api(route+'/strategy','POST',{updatedAt:factEdit.updatedAt},400);
  assert.match(changedSpec.error,/第 2 个方向的取舍的规格原值校验失败.*545G/);
  assertStale(await api(route),genericPlan);
  const report=await api('/api/settings/tools?module=sets');assert.ok(report.recent.some(r=>r.tool==='strategy'&&r.projectId===p.id&&r.inputTokens===13));assert.ok(report.recent.some(r=>r.tool==='plan'&&r.projectId===p.id&&r.outputTokens===17));
 }finally{
  if(child?.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});
  for(const s of mocks){s.closeAllConnections();await new Promise(r=>s.close(r));}
  assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});
 }
});
