import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {purchaseStrategyFixture} from './helpers/creative-strategy.mjs';
import {DatabaseSync} from 'node:sqlite';
import {authenticatedFetch} from './helpers/authenticated-fetch.mjs';

test('HTTP photography rejection retains raw response and field evidence without contaminating successful principles',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'sets-photography-http-'));const calls=[];const images=[];let rejectionMode='unknown';let latestRawResponse;let db;
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const principles={purpose:'商品本体展示',scenes:'不布置装饰的展示空间',props:'不加装饰道具',lighting:'相机右上方来光',camera:'商品中部高度，轻微俯角',visibleParts:'完整外形与连接处'};
 const model=createServer(async(req,res)=>{
  try{let raw='';for await(const b of req)raw+=b;res.setHeader('Content-Type','application/json');
   if(req.url.includes('/images/')){images.push(raw);res.end(JSON.stringify({data:[{b64_json:png}]}));return;}
   const body=JSON.parse(raw),prompt=body.messages.find(m=>m.role==='user').content.find(c=>c.type==='text').text;
   let result;
   if(prompt.includes('本次只生成电商套图策略文案')){calls.push('strategy');result={creativeStrategy:purchaseStrategyFixture()};}
   else if(prompt.startsWith('为普通电商套图生成全套拍摄原则')){calls.push('principles');result={principles};}
   else if(prompt.startsWith('为普通电商套图一次完成任务分配')){
    calls.push('photographyTasks');const slots=JSON.parse(prompt.split('固定任务槽位：')[1].split('\n')[0]);
    result={tasks:slots.map((s,i)=>({id:s.id,purpose:s.purpose||'呈现商品已知外形'+i,scene:'不布置装饰的展示空间',props:[],lighting:principles.lighting,camera:principles.camera,visibleParts:principles.visibleParts}))};
   }else if(prompt.startsWith('仅生成三个供选择的整套视觉方向')){
    calls.push('visual');assert.ok(prompt.includes(JSON.stringify(principles)));result={styleDirections:['简约','安静','轻快'].map((name,i)=>({title:name,theme:name+'表达',concept:'采用'+name+'气质配色',visualHook:'外形'+i,palette:['灰','米','蓝'][i],lighting:'遵守右上方来光',typography:'简洁字体'+i,sceneComposition:'遵守拍摄原则'}))};
   }else if(prompt.startsWith('为电商商品策划整套')){
    calls.push('cards');const fixed=JSON.parse(prompt.split('本轮固定任务与拍摄说明：')[1].split('\n')[0]);
    result={globalVisualDirection:'传播主题：已知外形',items:fixed.map((s,i)=>({taskId:s.id,name:'商品展示'+i,cateName:s.cateName,role:s.purpose,goal:s.purpose,description:'原构图'+i,prompt:'原稿场景和用光'+i,referenceImageNumbers:[1],lockedCopy:{headline:'',subheadline:'',paramText:''}}))};
   }else throw Error('Unexpected mock text request '+prompt.slice(0,40));
   if(prompt.startsWith('为普通电商套图一次完成任务分配')){
    if(rejectionMode==='unknown')result.tasks[0].pose='托底座（未知字段）';
    if(rejectionMode==='basis')result.tasks[0].props=[{name:'餐盘',basis:['unknown-source']}];
   }
   const content=prompt.startsWith('为普通电商套图一次完成任务分配')&&rejectionMode==='invalid-json'?'{broken':JSON.stringify(result);
   latestRawResponse='  '+JSON.stringify({id:'fixture-provider-response',choices:[{message:{content}}]},null,2)+'\n';
   res.end(latestRawResponse);
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:e.message}));}
 });
 await new Promise(r=>model.listen(0,'127.0.0.1',r));
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:directory,ALLOW_MODEL_REQUESTS:'1',ALLOW_TEXT_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${model.address().port}/v1`,AI_API_KEY:'local-fixture',AI_TEXT_MODEL:'fixture-text',AI_IMAGE_MODEL:'fixture-image',AI_IMAGE_BASE_URL:`http://127.0.0.1:${model.address().port}/v1`,AI_IMAGE_API_KEY:'local-fixture'},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{db?.close();if(child.exitCode===null){const end=new Promise(r=>child.once('exit',r));child.kill();await end;}model.closeAllConnections();await new Promise(r=>model.close(r));assert.equal(join(directory,'..'),tmpdir());await rm(directory,{recursive:true,force:true});});
 const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
 async function api(path,method='GET',body,status=200){const r=await authenticatedFetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
 const a=await api('/api/assets','POST',{name:'fixture.png',data:'data:image/png;base64,'+png},201);
 const prices=(await api('/api/admin/overview')).prices;await api('/api/admin/prices','POST',{prices:{...prices,text_visual_direction:0}});
 let p=await api('/api/projects','POST',{kind:'sets',product:'透明杯',evidenceSellingPoints:'杯身透明',brief:'2. 核心卖点\n杯身透明',language:'无文案',assetIds:[a.id],mainCount:1,detailCount:3,planningMode:'smart',textMode:'live',mode:'live',researchEnabled:false,visualReviewEnabled:false},201);
 p=await api(`/api/projects/${p.id}/strategy`,'POST',{updatedAt:p.updatedAt});p=await api(`/api/projects/${p.id}/select-strategy`,'POST',{updatedAt:p.updatedAt,selectedId:'a'});
 assert.deepEqual(calls,['strategy'],'selecting why-to-buy must not call photography');
 p=(await api(`/api/projects/${p.id}/visual`,'POST',{})).project;
 assert.deepEqual(calls,['strategy','principles','visual']);assert.equal(p.setsPhotography.tasks,undefined);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,selectedStyleDirectionId:p.styleDirections[0].directionUid});
 const before=structuredClone(p);
 db=new DatabaseSync(join(directory,'studio.sqlite'),{readOnly:true});
 const rows=kind=>db.prepare('SELECT body FROM records WHERE kind=?').all(kind).map(r=>JSON.parse(r.body));
 const principleReservation=structuredClone(rows('pointReservations').find(r=>r.id===p.planningSteps.photographyPrinciples.reservationId));
 for(const [mode,field,fragment]of [['unknown','tasks[0].pose','托底座（未知字段）'],['basis','tasks[0].props[0].basis[0]','unknown-source'],['invalid-json','$',null]]){
  rejectionMode=mode;
  await api(`/api/projects/${p.id}/plan`,'POST',{},mode==='invalid-json'?500:409);
  p=await api(`/api/projects/${p.id}`);
  const evidence=rows('photographyRejections').find(e=>e.projectId===p.id&&e.rawResponse===latestRawResponse);
  assert.ok(evidence,'the current rejected response must have its own evidence');
  assert.equal(evidence.rawResponse,latestRawResponse);assert.equal(evidence.responseUnavailable,false);
  assert.equal(evidence.stage,'photographyTasks');assert.equal(evidence.field,field);
  if(fragment!==null)assert.equal(evidence.fragment,fragment);else assert.ok(evidence.fragment.includes('{broken'));
  assert.equal(p.setsPhotography.tasks,undefined);assert.equal(p.planningSteps.photographyTasks,undefined);
  assert.deepEqual(p.cards,before.cards);assert.deepEqual(p.setsPhotography.principles,before.setsPhotography.principles);
  assert.deepEqual(p.planningSteps.photographyPrinciples,before.planningSteps.photographyPrinciples);
  assert.deepEqual(rows('pointReservations').find(r=>r.id===principleReservation.id),principleReservation);
  assert.equal(rows('pointReservations').find(r=>r.id===evidence.reservationId).status,'refunded');
  assert.equal(images.length,0);
 }
 assert.equal(calls.filter(c=>c==='principles').length,1);
});
