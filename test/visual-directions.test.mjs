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
  if(failure==='写入失败')f.store.put=()=>{throw Error(failure);};
  if(failure==='结算失败')f.management.settle=()=>{throw Error(failure);};
  let calls=0;
  await assert.rejects(f.run(async()=>{
    calls++;
    if(failure==='网络失败')throw Error(failure);
    if(failure==='校验失败')return {};
    if(failure==='资料冲突')f.raw.put('projects',{...f.project,style:'用户最新编辑'});
    return output;
  }),failure==='资料冲突'?{status:409}:failure==='余额不足'?{status:402}:failure==='校验失败'?{code:'VISUAL_DIRECTION_FORMAT'}:new RegExp(failure));
  assert.equal(calls,failure==='校验失败'?2:1);
  assert.equal(f.raw.list('pointReservations').length,0);
  assert.equal(f.management.wallet('fixture').totalSpent,0);
  assert.equal(f.management.wallet('fixture').balance,failure==='余额不足'?0:10);
  const saved=f.raw.get('projects','p');
  assert.deepEqual(saved.styleDirections,[legacy]);
  assert.equal(saved.selectedStyleDirectionId,legacy.id);
  if(failure==='资料冲突')assert.equal(saved.style,'用户最新编辑');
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
  const provider=createServer(async(req,res)=>{
    let body='';
    for await(const chunk of req)body+=chunk;
    requests.push({url:req.url,...JSON.parse(body)});
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(output)}}]}));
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
  for(const [kind,endpoint] of [['sets','/api/projects'],['setsLab','/api/sets-lab/projects']]){
    let p=await api(endpoint,'POST',{kind,product:'啤酒杯',textMode:'live',assetIds:[product.id,spec.id],
      assetPurposes:{[product.id]:'product',[spec.id]:'spec'},setsConfirmation:'杯体透明'},201);
    p=await api(endpoint+'/'+p.id,'PUT',{...p,textMode:'live',assetIds:[product.id,spec.id],
      assetPurposes:{[product.id]:'product',[spec.id]:'spec'},...(kind==='setsLab'?{setsConfirmation:'杯体透明'}:{})});
    await api('/api/admin/prices','POST',{prices},200);
    await api(endpoint+'/'+p.id+'/visual','POST',{},428);
    await api('/api/admin/prices','POST',{prices:{...prices,[visualDirectionFeature]:0}},200);
    const result=await api(endpoint+'/'+p.id+'/visual','POST',{});
    const saved=result.project||result;
    assert.equal(saved.styleDirections.length,3);
    assert.deepEqual(saved.visualAssetIds,[product.id]);
    assert.equal(saved.selectedStyleDirectionId,null);
    if(kind==='setsLab')assert.equal(saved.setsConfirmation,'杯体透明');
    const selected=await api(endpoint+'/'+p.id,'PUT',{...saved,selectedStyleDirectionId:saved.styleDirections[0].directionUid});
    assert.equal(selected.selectedStyleDirection?.title,'漫饮');
    const edited=await api(endpoint+'/'+p.id,'PUT',{...selected,style:'使用低饱和灰色背景'});
    assert.equal(edited.selectedStyleDirectionId,selected.selectedStyleDirectionId);
    assert.equal(edited.selectedStyleDirection.needsReview,true);
  }
  assert.equal(requests.length,2);
  for(const request of requests){
    assert.equal(request.url,'/v1/chat/completions');
    assert.equal(request.messages[1].content.filter(x=>x.type==='image_url').length,1);
  }
  const script=await fetch(base+'/visual-directions.js');
  assert.equal(script.status,200);
  assert.match(await script.text(),/export function directionForDisplay/);
});
