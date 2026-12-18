import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
import {extractVisualBrief,formatStyleDirectionsV2,generateVisualDirections,visualDirectionFeature,visualStylePromptV2} from '../lib/visual-directions.mjs';
import {directionForDisplay,directionPlanningInput,savedDirectionSelection} from '../public/visual-directions.js';
import {strategyHandoff} from '../lib/creative-strategy.mjs';
import {setsStrategyKey,selectedSetsStrategy} from '../lib/sets-strategy-selection.mjs';

test('视觉请求省略空资料，保留其他非空字段与风格原值，不修改保存对象',()=>{
  const base={kind:'sets',product:'杯',brief:'1. 产品名称\n旧名称\n2. 核心卖点\n透明杯身',market:'中国大陆',platform:'淘宝',language:'简体中文'};
  for(const empty of [undefined,null,'','  \n  ']){
    const p={...base,material:empty,styleManual:typeof empty==='string'?empty:''};
    const before=structuredClone(p),prompt=visualStylePromptV2(p);
    assert.doesNotMatch(prompt,/已确认视觉资料：|用户风格偏好：|未填写|将它作为参考，允许探索不同方向|project\.product|project\.brief/);
    assert.match(prompt,/商品名称：杯/);assert.match(prompt,/1\. 产品名称\n旧名称/);
    assert.match(prompt,/不猜测材质、性能或认证/);
    assert.deepEqual(p,before);
  }
  const p={...base,material:'  玻璃  ',styleManual:'  柔和自然光  '};
  const before=structuredClone(p),prompt=visualStylePromptV2(p);
  assert.ok(prompt.includes('已确认视觉资料：{"material":"  玻璃  "}'));
  assert.ok(prompt.includes('用户风格偏好：  柔和自然光  。将它作为参考，允许探索不同方向。'));
  assert.deepEqual(p,before);
  const lab={...base,kind:'setsLab',material:'',setsConfirmation:'杯体透明',temperatureRange:'常温'};
  const labBefore=structuredClone(lab);
  const labPrompt=visualStylePromptV2(lab);
  assert.ok(labPrompt.includes('已确认视觉资料：{"setsConfirmation":"杯体透明","temperatureRange":"常温"}'));
  assert.deepEqual(lab,labBefore);
  assert.ok(!visualStylePromptV2({...lab,setsConfirmation:'',temperatureRange:''}).includes('已确认视觉资料：'));
});

test('套图视觉方向定义共同的实体场景，逐图独立决定机位',()=>{
  const p={kind:'sets',product:'透明杯',brief:'1. 产品名称\n透明杯\n2. 核心卖点\n直筒杯身与厚底',market:'中国大陆',platform:'淘宝',language:'简体中文'};
  const prompt=visualStylePromptV2(p);
  assert.match(prompt,/sceneComposition[^\n]*场景/);
  assert.match(prompt,/同一个拍摄场景/);
  assert.match(prompt,/机位/);
  assert.doesNotMatch(prompt,/sceneComposition 只写可延展到不同画面的主题氛围/);
});

test('视觉名称只对相同非空名称去重，冲突保留名称，空值不丢名称',()=>{
  const name='淡紫直筒透明高脚香槟杯';
  const makeBrief=value=>`1. 产品名称\n${value}\n\n2. 核心卖点\n透明杯身\n3. 适用人群\n不应发送的人群建议\n4. 期望场景\n朋友小聚\n5. 具体参数\n口径：42±1MM\n高度：261±1MM\n6. 目标平台及平台风格\n不应发送的平台要求`;
  const base={kind:'sets',product:name,brief:makeBrief(name),material:'',style:'',market:'中国大陆',platform:'抖音电商',language:'简体中文'};
  const before=structuredClone(base);
  const same=visualStylePromptV2(base);
  assert.equal(same.split(name).length-1,1);
  assert.ok(same.includes('商品名称：'+name));
  const briefPart=same.split('视觉相关简报')[1].split('当前市场：')[0];
  assert.doesNotMatch(briefPart,/产品名称/);
  for(const value of ['透明杯身','朋友小聚','42±1MM','261±1MM'])assert.ok(briefPart.includes(value));
  assert.doesNotMatch(same,/不应发送/);
  assert.ok(!same.includes('已确认视觉资料：'));
  assert.ok(!same.includes('用户风格偏好：'));
  assert.deepEqual(base,before);
  const conflict=visualStylePromptV2({...base,product:'用户改后的商品名称'});
  assert.ok(conflict.includes('商品名称：用户改后的商品名称'));
  assert.ok(conflict.includes('1. 产品名称\n'+name));
  const emptyProduct=visualStylePromptV2({...base,product:''});
  assert.ok(emptyProduct.includes('1. 产品名称\n'+name));
  const emptyBrief=visualStylePromptV2({...base,brief:makeBrief('')});
  assert.ok(emptyBrief.includes('商品名称：'+name));
  assert.ok(visualStylePromptV2({...base,brief:''}).includes('商品名称：'+name));
  for(const heading of ['产品名称：','1、产品名称','1．产品名称']){
    const prompt=visualStylePromptV2({...base,brief:base.brief.replace('1. 产品名称',heading)});
    assert.equal(prompt.split(name).length-1,1);
  }
  // A longer description is not an exact duplicate and must not be discarded.
  assert.ok(visualStylePromptV2({...base,brief:makeBrief(name+'，附带产品描述')}).includes(name+'，附带产品描述'));
  assert.ok(extractVisualBrief(base.brief).includes('1. 产品名称\n'+name));
});

test('视觉交接按保存的选中编号筛选疑点，去重主题，不改保存策略或共享交接',()=>{
  const motivation='看清饮品状态，拿取更方便';
  const directions=['a','b','c'].map(id=>({id,motivation:id==='c'?'另一种购买理由':motivation,basis:['透明杯身'],occasion:'朋友小聚',tradeoff:'外观仅作为加分项'}));
  const uncertainties=[
    {text:'仅影响外观',directionIds:['a'],impact:'影响外观动机'},
    {text:'通透度不足',directionIds:['b'],impact:'影响已选动机'},
    {text:'另一动机的疑点',directionIds:['c'],impact:'影响另一动机'},
    {text:'共同疑点',directionIds:['a','b'],impact:'也影响已选动机'},
    '旧版无编号疑点',
    {text:'缺少编号的旧疑点',impact:'不可判断归属'},
    {text:'空编号疑点',directionIds:[],impact:'不可判断归属'},
  ];
  const result={version:2,selectedId:'a',theme:motivation,directions,uncertainties};
  const p={kind:'sets',product:'透明杯',brief:'1. 产品名称\n透明杯\n2. 核心卖点\n透明杯身\n3. 适用人群\n不应发送的人群建议\n4. 期望场景\n朋友小聚\n5. 具体参数\n口径：42±1MM\n高度：261±1MM\n6. 目标平台及平台风格\n不应发送的平台画面',market:'中国大陆',platform:'抖音电商',language:'简体中文',purchaseAudience:{primaryId:'town-youth',secondaryId:'white-collar'}};
  p.setsStrategy={inputKey:setsStrategyKey(p),selectedId:'b',result};
  const before=structuredClone(p);
  const read=project=>{
    const prompt=visualStylePromptV2(project);
    const packet=JSON.parse(prompt.split('用户已选定的策略：')[1].split('。三个方向都必须')[0]);
    return {prompt,packet};
  };
  const {prompt,packet}=read(p);
  assert.deepEqual(packet.selected,{motivation,basis:['透明杯身'],occasion:'朋友小聚',tradeoff:'外观仅作为加分项'});
  assert.deepEqual(packet.uncertainties,[{text:'通透度不足',impact:'影响已选动机'},{text:'共同疑点',impact:'也影响已选动机'}]);
  assert.equal(Object.hasOwn(packet,'theme'),false);
  assert.equal(prompt.split(motivation).length-1,1);
  assert.doesNotMatch(prompt,/仅影响外观|另一动机的疑点|旧版无编号疑点|缺少编号的旧疑点|空编号疑点|不应发送/);
  assert.match(prompt,/小镇青年.*新锐白领/);
  assert.match(prompt,/次人群只补充同一套表达/);
  assert.match(prompt,/未选购买人群时不补人群/);
  assert.match(prompt,/42±1MM/);assert.match(prompt,/261±1MM/);
  assert.deepEqual(p,before);
  const shared=strategyHandoff(selectedSetsStrategy(p));
  assert.equal(shared.theme,motivation);
  assert.deepEqual(shared.uncertainties,uncertainties);
  // A recommendation for a and identical wording on a/b cannot override saved b.
  assert.equal(selectedSetsStrategy(p).selectedId,'b');
  const distinct={...p,manualTheme:'不同的传播主题'};
  distinct.setsStrategy={...p.setsStrategy,inputKey:setsStrategyKey(distinct)};
  assert.equal(read(distinct).packet.theme,'不同的传播主题');
  const similar={...p,manualTheme:motivation+' '};
  similar.setsStrategy={...p.setsStrategy,inputKey:setsStrategyKey(similar)};
  assert.equal(read(similar).packet.theme,motivation+' ');
  const empty={...p,setsStrategy:{...p.setsStrategy,result:{...result,uncertainties:uncertainties.filter(row=>!Array.isArray(row.directionIds))}}};
  assert.deepEqual(read(empty).packet.uncertainties,[]);
});
import {setsPurchaseStrategyInput,setsPurchaseStrategyPrompt} from '../lib/sets-purchase-strategy.mjs';

test('视觉请求过滤人群建议副本，保留场景和已选主次人群，通用提取默认行为不变',()=>{
  const audience='建议：喜爱雅致清新餐桌搭配的家居与社交待客人';
  for(const heading of ['3. 适用人群','3、适用人群建议：','适用人群\\建议','### 3. 适用人群']){
    const brief=['1. 产品名称','透明杯','2. 核心卖点','透明杯身',heading,audience,'','偏好柔紫色的补充建议','4. 期望场景','建议：朋友小聚盛放果茶','5. 具体参数','高度：261±1MM','资料核对提醒','材质待核对','6. 目标平台及平台风格','首屏柔紫配色画面'].join('\n');
    const p={kind:'sets',product:'透明杯',brief,platform:'抖音电商',market:'中国大陆',language:'简体中文',purchaseAudience:{primaryId:'white-collar',secondaryId:'middle-class'}};
    const before=structuredClone(p),prompt=visualStylePromptV2(p);
    assert.doesNotMatch(prompt,/适用人群|喜爱雅致清新餐桌搭配|偏好柔紫色的补充建议|首屏柔紫配色画面/);
    for(const value of ['透明杯身','朋友小聚盛放果茶','261±1MM','材质待核对','新锐白领','资深中产','25-35 岁','36-50 岁','都市职场年龄感','成熟稳重','以主人群为主要沟通对象','次人群只补充同一套表达'])assert.ok(prompt.includes(value),value);
    assert.ok(extractVisualBrief(brief).includes(audience));
    assert.doesNotMatch(setsPurchaseStrategyPrompt(p,setsPurchaseStrategyInput(p)),/喜爱雅致清新餐桌搭配|偏好柔紫色的补充建议/);
    const unselected=visualStylePromptV2({...p,purchaseAudience:null});
    assert.match(unselected,/用户未选购买人群，本轮不设人群约束/);
    assert.doesNotMatch(unselected,/适用人群|喜爱雅致清新餐桌搭配|偏好柔紫色的补充建议|新锐白领|资深中产|"primary"/);
    assert.deepEqual(p,before);
  }
});

const legacy = {id:'direction-1',title:'旧方向',reason:'理念',scene:'场景',composition:'排列'};
const output = {styleDirections:[
  ['漫饮','窗边聚会','侧光照亮杯壁肌理'],
  ['几何','秩序陈列','俯拍突出圆形杯口'],
  ['陪伴','家庭日常','近景展现把手轮廓']
].map(([title,theme,visualHook])=>({title,theme,visualHook,concept:'理念',palette:'配色',lighting:'布光',typography:'层级',sceneComposition:'场景'}))};

async function fixture(t,kind='sets') {
  const folder=await mkdtemp(join(tmpdir(),'studio-visual-'));
  const raw=openStore(folder);
  t.after(async()=>{raw.close();await rm(folder,{recursive:true,force:true});});
  const management=createManagement(raw,new AsyncLocalStorage());
  const store=management.store;
  const asset=store.put('assets',{id:'photo',contentHash:'photo-hash'});
  const project=store.put('projects',{id:'p',kind,assetIds:[asset.id],product:'啤酒杯',
    brief:'保留简报',style:'保留手动要求',styleDirections:[legacy],selectedStyleDirectionId:legacy.id});
  const price=values=>raw.put('billingSettings',{id:'prices',values:{text_help:7,...values},
    rules:[{feature:'*',model:'*',resolution:'text',cost:6}]});
  price({});
  const run=requestModel=>generateVisualDirections({project,userId:'fixture',settings:{textModel:'fixture-model'},
    assets:[asset],store,management,requestModel});
  return {raw,store,management,project,run,price};
}

test('视觉简报匹配编号及独立标题，保留不确定段落和卖点所需参数',()=>{
  const brief=['1. 产品名称','杯子','核心卖点：','1. 470ml 便于携带','5. 具体参数','口径：85mm','容量：470ml','重量：500g','公差：1mm','自述资料','6. 目标平台及平台风格','旧平台建议','','品牌待确认'].join('\n');
  const visual=extractVisualBrief(brief);
  assert.match(visual,/口径：85mm/);
  assert.match(visual,/1\. 470ml 便于携带/);
  assert.match(visual,/容量：470ml/);
  assert.match(visual,/自述资料/);
  assert.match(visual,/品牌待确认/);
  assert.doesNotMatch(visual,/重量|公差|旧平台建议/);
  assert.equal(extractVisualBrief('产品名称\n在正文里写核心卖点，重量：500g'),'产品名称\n在正文里写核心卖点，重量：500g');
  const prompt=visualStylePromptV2({kind:'setsLab',language:'无文案',brief,setsConfirmation:'杯体透明',material:'玻璃',temperatureRange:'常温'});
  assert.match(prompt,/杯体透明/);
  assert.match(prompt,/玻璃/);
  assert.match(prompt,/常温/);
  assert.match(prompt,/本企划无文案/);
});

test('方向校验拒绝非字符串、包含关系和连续重叠',()=>{
  for(const invalid of [{typography:3},{theme:'窗边聚会加长'},{visualHook:['钩子']}]) {
    const bad=structuredClone(output);
    Object.assign(bad.styleDirections[1],invalid);
    assert.throws(()=>formatStyleDirectionsV2(bad,'fixture'),{code:'VISUAL_DIRECTION_FORMAT'});
  }
  const bad=structuredClone(output);
  bad.styleDirections[0].theme='甲一二三四五六七八九十一二乙';
  bad.styleDirections[1].theme='丙一二三四五六七八九十一二丁';
  assert.throws(()=>formatStyleDirectionsV2(bad,'fixture'),{code:'VISUAL_DIRECTION_FORMAT'});
});

test('未配置拒绝调用，显式免费仍留消费记录，格式重试不重复结算',async t=>{
  const f=await fixture(t,'setsLab');
  let calls=0;
  await assert.rejects(f.run(async()=>{calls++;return output;}),{status:428});
  assert.equal(calls,0);
  f.price({[visualDirectionFeature]:0});
  const saved=await f.run(async()=>++calls===1?{}:output);
  assert.equal(calls,2);
  assert.equal(saved.selectedStyleDirectionId,null);
  assert.equal(saved.selectedStyleDirection,null);
  assert.equal(saved.styleManual,'保留手动要求');
  assert.equal(saved.brief,f.project.brief);
  assert.equal(new Set(saved.styleDirections.map(d=>d.directionUid)).size,3);
  assert.ok(saved.styleDirections.every(d=>d.schemaVersion===2));
  const [r,...others]=f.raw.list('pointReservations');
  assert.deepEqual([r.cost,r.status,r.reference,others.length],[0,'consumed',saved.directionSetId,0]);
  assert.equal(f.raw.list('pointLedger').length,0);
});

test('成功后按独立正价只结算一次',async t=>{
  const f=await fixture(t);
  f.price({[visualDirectionFeature]:4});
  f.management.ledger('fixture','adjust',10,0,'fixture');
  await f.run(async()=>output);
  assert.equal(f.management.wallet('fixture').balance,6);
  assert.equal(f.management.wallet('fixture').totalSpent,4);
  assert.equal(f.raw.list('pointReservations').length,1);
});

for(const failure of ['余额不足','写入失败','结算失败','网络失败','校验失败','资料冲突'])test(failure+'保留旧方向与选中',async t=>{
  const f=await fixture(t);
  f.price({[visualDirectionFeature]:4});
  if(failure!=='余额不足')f.management.ledger('fixture','adjust',10,0,'fixture');
  if(failure==='写入失败'){const put=f.store.put;f.store.put=(kind,value)=>{if(kind==='projects'&&value.visualTiming?.status==='succeeded')throw Error(failure);return put(kind,value);};}
  if(failure==='结算失败')f.management.settle=()=>{throw Error(failure);};
  let calls=0;
  await assert.rejects(f.run(async()=>{
    calls++;
    if(failure==='网络失败')throw Error(failure);
    if(failure==='校验失败')return {};
    if(failure==='资料冲突')f.raw.put('projects',{...f.project,style:'用户最新编辑'});
    return output;
  }),failure==='资料冲突'?{status:409}:failure==='余额不足'?{status:402}:failure==='校验失败'?{code:'VISUAL_DIRECTION_FORMAT'}:new RegExp(failure));
  assert.equal(calls,failure==='余额不足'?0:failure==='校验失败'?2:1);
  assert.equal(f.raw.list('pointReservations').length,0);
  assert.equal(f.management.wallet('fixture').totalSpent,0);
  assert.equal(f.management.wallet('fixture').balance,failure==='余额不足'?0:10);
  const saved=f.raw.get('projects','p');
  assert.deepEqual(saved.styleDirections,[legacy]);
  assert.equal(saved.selectedStyleDirectionId,legacy.id);
  if(failure==='资料冲突'){assert.equal(saved.style,'用户最新编辑');assert.equal(saved.unappliedVisualResult.styleDirections.length,3);assert.equal(saved.unappliedVisualResult.needsReview,true);}
});

test('旧方向只映射读取，完整拼接精确拆分，手动风格优先',()=>{
  const style='手改要求\n\n'+[legacy.title,legacy.reason,'','','',legacy.scene,legacy.composition].join('\n');
  const p={kind:'setsLab',style,styleDirections:[legacy],selectedStyleDirectionId:legacy.id};
  assert.equal(directionForDisplay(legacy).theme,'旧方向（主题未单独填写）');
  assert.equal(directionPlanningInput(p).selectedStyleDirection.typography,'');
  assert.equal(directionPlanningInput(p).selectedStyleDirection.sceneComposition,'场景\n\n排列');
  assert.equal(savedDirectionSelection(p,p).styleManual,'手改要求');
  assert.equal(directionPlanningInput({...p,style:style+'另一个要求'}).styleManual,style+'另一个要求');
  const selection=savedDirectionSelection({...p,style:'新要求'},p);
  assert.equal(selection.selectedStyleDirection.needsReview,true);
  assert.equal(selection.styleManual,'新要求');
  assert.equal(savedDirectionSelection({selectedStyleDirectionId:'过期'},p).selectedStyleDirection,null);
});

test('两个 4318 源码入口调用同一视觉方向链路，参数图不发送',async t=>{
  const {createServer}=await import('node:http');
  const {spawn}=await import('node:child_process');
  const directory=await mkdtemp(join(tmpdir(),'studio-visual-api-'));
  const requests=[];
  let entered,release;
  const provider=createServer(async(req,res)=>{
    let body='';
    for await(const chunk of req)body+=chunk;
    requests.push({url:req.url,...JSON.parse(body)});
    res.setHeader('content-type','application/json');
    const requestPrompt=requests.at(-1).messages[1].content[0].text;
    const isStrategy=requestPrompt.includes('本次只生成电商套图策略文案');
    const isPhotography=requestPrompt.startsWith('为普通电商套图生成全套拍摄原则');
    if(!isStrategy&&!isPhotography&&entered){entered();await new Promise(resolve=>release=resolve);}
    const result=isStrategy?{creativeStrategy:(await import('./helpers/creative-strategy.mjs')).purchaseStrategyFixture()}:isPhotography?{principles:{purpose:'商品为主体',scenes:'按有依据的任务使用展示空间',props:'无必要不加道具',lighting:'右上方来光，保留实物层次',camera:'商品中部高度，轻微俯角',visibleParts:'完整商品轮廓'}}:output;
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,
    env:{...process.env,PORT:'0',STUDIO_DATA_DIR:directory,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'1',
      AI_BASE_URL:'http://127.0.0.1:'+provider.address().port+'/v1',AI_API_KEY:'fixture-only',AI_TEXT_MODEL:'fixture-visual'},
    stdio:['ignore','pipe','pipe']});
  t.after(async()=>{
    if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);child.kill();});
    await new Promise(resolve=>provider.close(resolve));
    await rm(directory,{recursive:true,force:true});
  });
  const base=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('测试服务启动超时')),10000);
    let log='';
    child.stderr.on('data',chunk=>{log+=chunk;});
    child.once('error',reject);
    child.once('exit',code=>{clearTimeout(timeout);reject(Error('测试服务退出 '+code+' '+log));});
    child.stdout.on('data',chunk=>{
      const matched=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if(matched){clearTimeout(timeout);resolve(matched[0]);}
    });
  });
  let cookie;
  async function api(path,method='GET',body,status=200){
    const response=await fetch(base+path,{method,headers:{'content-type':'application/json',...(cookie?{cookie}:{})},
      body:body===undefined?undefined:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,status,JSON.stringify(result));
    cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie;
    return result;
  }
  await api('/api/auth/setup','POST',{username:'admin',password:'Fixture-visual-938!'},201);
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
  const product=await api('/api/assets','POST',{name:'product.png',data:png},201);
  const specBytes=Buffer.concat([Buffer.from(png.split(',')[1],'base64'),Buffer.from('spec-fixture')]);
  const spec=await api('/api/assets','POST',{name:'spec.png',data:'data:image/png;base64,'+specBytes.toString('base64')},201);
  const prices=(await api('/api/admin/overview')).prices;
  assert.equal(prices[visualDirectionFeature],null);
  const visualQuote=()=>api('/api/account/visual-estimate');
  const model='fixture-visual';
  const help={feature:'text_help',model,resolution:'text',cost:15};
  await api('/api/admin/prices','POST',{prices,rules:[help]});
  assert.deepEqual(await visualQuote(),{model,cost:null});
  for(const cost of [20,0]){
    await api('/api/admin/prices','POST',{prices,rules:[help,{feature:visualDirectionFeature,model,resolution:'*',cost}]});
    assert.deepEqual(await visualQuote(),{model,cost});
  }
  await api('/api/admin/prices','POST',{prices,rules:[]});
  for(const [kind,endpoint] of [['sets','/api/projects'],['setsLab','/api/sets-lab/projects']]){
    let p=await api(endpoint,'POST',{kind,product:'啤酒杯',brief:'2. 核心卖点\n杯体透明',textMode:'live',researchEnabled:false,assetIds:[product.id,spec.id],
      assetPurposes:{[product.id]:'product',[spec.id]:'spec'},setsConfirmation:'杯体透明'},201);
    p=await api(endpoint+'/'+p.id,'PUT',{...p,textMode:'live',assetIds:[product.id,spec.id],
      assetPurposes:{[product.id]:'product',[spec.id]:'spec'},...(kind==='setsLab'?{setsConfirmation:'杯体透明'}:{})});
    await api('/api/admin/prices','POST',{prices},200);
    if(kind==='sets'){
      p=await api(endpoint+'/'+p.id+'/strategy','POST',{updatedAt:p.updatedAt});
      p=await api(endpoint+'/'+p.id+'/select-strategy','POST',{updatedAt:p.updatedAt,selectedId:'a'});
    }
    await api(endpoint+'/'+p.id+'/visual','POST',{},428);
    await api('/api/admin/prices','POST',{prices:{...prices,[visualDirectionFeature]:0}},200);
    let started;const ready=new Promise(resolve=>started=resolve);entered=started;
    const pending=api(endpoint+'/'+p.id+'/visual','POST',{});await ready;
    const running=(await api('/api/admin/ops/tasks?status=running')).items.find(t=>t.projectId===p.id&&t.feature===visualDirectionFeature);
    assert.ok(running);assert.equal(running.billingStatus,'not_charged');assert.equal(running.duration.active,true);assert.ok(running.duration.totalMs>=0);
    entered=null;release();const result=await pending;
    const completed=(await api('/api/admin/ops/tasks')).items.filter(t=>t.projectId===p.id&&t.feature===visualDirectionFeature);
    assert.equal(completed.length,1);assert.equal(completed[0].id,running.id);assert.equal(completed[0].status,'succeeded');assert.equal(completed[0].billingStatus,'consumed');assert.equal(completed[0].duration.active,false);
    const saved=result.project||result;
    assert.equal(saved.styleDirections.length,3);
    assert.deepEqual(saved.visualAssetIds,[product.id]);
    assert.equal(saved.selectedStyleDirectionId,null);
    if(kind==='setsLab')assert.equal(saved.setsConfirmation,'杯体透明');
    const selected=await api(endpoint+'/'+p.id,'PUT',{...saved,selectedStyleDirectionId:saved.styleDirections[0].directionUid});
    assert.equal(selected.selectedStyleDirection?.title,'漫饮');
    const edited=await api(endpoint+'/'+p.id,'PUT',{...selected,style:'使用低饱和灰色背景'});
    if(kind==='sets')assert.equal(edited.selectedStyleDirectionId,null);
    else {
      assert.equal(edited.selectedStyleDirectionId,selected.selectedStyleDirectionId);
      assert.equal(edited.selectedStyleDirection.needsReview,true);
    }
  }
  assert.equal(requests.length,3);
  assert.equal(requests.filter(r=>r.messages[1].content[0].text.startsWith('为普通电商套图生成全套拍摄原则')).length,0);
  for(const request of requests){
    assert.equal(request.url,'/v1/chat/completions');
    assert.equal(request.messages[1].content.filter(x=>x.type==='image_url').length,1);
  }
  const script=await fetch(base+'/visual-directions.js');
  assert.equal(script.status,200);
  assert.match(await script.text(),/export function directionForDisplay/);
});

test('视觉任务在模型返回前可查询，成功后同一任务且无重复结算行',async t=>{
 const f=await fixture(t);f.price({[visualDirectionFeature]:0});
 let resolve,entered;const gate=new Promise(r=>resolve=r),ready=new Promise(r=>entered=r);
 const running=f.run(async()=>{entered();return gate;});await ready;
 const [task]=f.management.textTasks();assert.equal(task.status,'running');assert.equal(task.billingStatus,'not_charged');
 assert.equal(f.raw.list('pointReservations').length,0);assert.equal(f.raw.list('pointLedger').length,0);
 resolve(output);await running;
 const tasks=f.management.textTasks();assert.equal(tasks.length,1);assert.equal(tasks[0].id,task.id);assert.equal(tasks[0].status,'succeeded');assert.equal(tasks[0].billingStatus,'consumed');
});
test('失败任务保留原因且不扣费；重启恢复包括零积分成功和中断任务',async t=>{
 const f=await fixture(t);f.price({[visualDirectionFeature]:0});
 await assert.rejects(f.run(async()=>{throw Error('模拟网络错误');}));
 assert.equal(f.management.textTasks()[0].status,'failed');assert.match(f.management.textTasks()[0].error,/模拟网络错误/);assert.equal(f.raw.list('pointReservations').length,0);
 const {recoverVisualTasks}=await import('../lib/visual-task-status.mjs');
 const task=f.raw.list('visualTasks')[0];f.raw.put('visualTasks',{...task,id:'interrupted',reference:'interrupted',status:'running',ownerPid:undefined});
 await f.run(async()=>output);const succeeded=f.raw.list('visualTasks').find(t=>t.status==='succeeded');f.raw.put('visualTasks',{...succeeded,status:'running'});
 recoverVisualTasks(f.raw);assert.equal(f.raw.get('visualTasks',succeeded.id).status,'succeeded');assert.equal(f.raw.get('visualTasks','interrupted').status,'failed');assert.equal(f.raw.list('pointReservations').length,1);
});
