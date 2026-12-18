import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {purchaseStrategyFixture} from './helpers/creative-strategy.mjs';
import {authenticatedFetch} from './helpers/authenticated-fetch.mjs';

test('local mock HTTP workflow caches photography, retains ids on replan, and sends the same notes to image execution',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'sets-photography-http-'));const calls=[];const images=[];
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const sharedScene='餐前调饮台，深木台面与橄榄绿釉面砖，暖侧灯';
 const alternateScenes=['晨间早餐桌，浅色亚麻桌布','朋友小聚餐边柜，哑光石材'];
 const shots=[
  {scene:'调饮台正前方，釉面砖后景衬出完整杯身',camera:'台面以上平视，完整杯身'},
  {scene:'同一台面右侧，木纹接触面衬出杯底',camera:'沿台面近摄底部'},
  {scene:'同一调饮台的餐巾边缘，保留木纹作为参照',camera:'由上方俯视杯沿'},
  {scene:'同一釉面砖的虚化区承托规格留白',camera:'从台面外侧正视杯身'}
 ];
 const principles={purpose:'商品本体展示',scenes:'不布置装饰的展示空间',props:'不加装饰道具',lighting:'相机右上方来光',camera:'商品中部高度，轻微俯角',visibleParts:'完整外形与连接处'};
 let rejectReview=true;
 let releaseText;
 let holdText=false;
 const model=createServer(async(req,res)=>{
  try{let raw='';for await(const b of req)raw+=b;res.setHeader('Content-Type','application/json');
   if(req.url.includes('/images/')){const payload=new Response(raw,{headers:{'content-type':req.headers['content-type']}});
    images.push(req.headers['content-type'].includes('multipart')?(await payload.formData()).get('prompt'):(await payload.json()).prompt);res.end(JSON.stringify({data:[{b64_json:png}]}));return;}
   const body=JSON.parse(raw),prompt=body.messages.find(m=>m.role==='user').content.find(c=>c.type==='text').text;
   let result;
   if(prompt.includes('本次只生成电商套图策略文案')){calls.push('strategy');result={creativeStrategy:purchaseStrategyFixture()};}
   else if(prompt.startsWith('仅生成三个供选择的整套视觉方向')){
    calls.push('visual');assert.ok(!prompt.includes(JSON.stringify(principles)));result={styleDirections:['简约','安静','轻快'].map((name,i)=>({title:name,theme:name+'表达',concept:'采用'+name+'气质配色',visualHook:'外形'+i,palette:['灰','米','蓝'][i],lighting:'遵守右上方来光',typography:'简洁字体'+i,sceneComposition:[sharedScene,...alternateScenes][i]}))};
   }else if(prompt.startsWith('你是电商营销画面审核')){
    calls.push('marketing');
    const line=prompt.split('\n').find(value=>value.startsWith('{"confirmedFacts"'));
    const {targets}=JSON.parse(line);
    result={items:rejectReview?[]:targets.map(({id})=>({id,status:'pass',reason:'画面与主题一致'}))};
   }else if(prompt.startsWith('为电商商品策划整套')){
    calls.push('cards');const fixed=JSON.parse(prompt.split('只返回JSON：')[1].split('。以上为本次')[0]).items;
    assert.ok(fixed.every(slot=>!('imgNum' in slot)&&!('directionInstanceId' in slot)&&!('prompt' in slot)));
    assert.ok(prompt.includes(sharedScene));
    for(const scene of alternateScenes)assert.ok(!prompt.includes(scene));
    result={globalVisualDirection:'传播主题：已知外形',sharedScene,items:fixed.map((s,i)=>({taskId:s.taskId,role:s.role||'呈现商品已知外形'+i,photography:{...shots[i],props:[{name:'餐盘',basis:['briefReference：搭配分享类餐食']},{name:'背景折面板',basis:[]}],lighting:principles.lighting,visibleParts:principles.visibleParts},description:'原构图'+i,prompt:'原稿场景和用光'+i,referenceImageNumbers:[1],lockedCopy:{headline:'',subheadline:'',paramText:''}}))};
   }else throw Error('Unexpected mock text request '+prompt.slice(0,40));
   if(holdText)await new Promise(resolve=>{releaseText=resolve;});
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:e.message}));}
 });
 await new Promise(r=>model.listen(0,'127.0.0.1',r));
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:directory,ALLOW_MODEL_REQUESTS:'1',ALLOW_TEXT_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${model.address().port}/v1`,AI_API_KEY:'local-fixture',AI_TEXT_MODEL:'fixture-text',AI_IMAGE_MODEL:'fixture-image',AI_IMAGE_BASE_URL:`http://127.0.0.1:${model.address().port}/v1`,AI_IMAGE_API_KEY:'local-fixture'},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{if(child.exitCode===null){const end=new Promise(r=>child.once('exit',r));child.kill();await end;}model.closeAllConnections();await new Promise(r=>model.close(r));assert.equal(join(directory,'..'),tmpdir());await rm(directory,{recursive:true,force:true});});
 const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
 async function api(path,method='GET',body,status=200){const r=await authenticatedFetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
 const initial=await api('/api/state');
 assert.ok(initial.revision);
 const poll=async()=> (await authenticatedFetch(base+'/api/state',{headers:{'X-State-Revision':initial.revision}})).json();
 assert.deepEqual(await poll(),{unchanged:true});
 const a=await api('/api/assets','POST',{name:'fixture.png',data:'data:image/png;base64,'+png},201);
 const deltaFrom=async snapshot=>(await authenticatedFetch(base+'/api/state',{headers:{'X-State-Revision':snapshot.revision,'X-State-Delta':'1'}})).json();
 const patch=await deltaFrom(initial);
 const changed=await poll();
 assert.deepEqual(patch.delta.assets.rows,[a]);
 assert.equal(patch.revision,changed.revision);
 assert.equal(patch.projects,undefined);
 assert.ok((await deltaFrom({revision:'unknown'})).projects);
 const bytes=value=>Buffer.byteLength(JSON.stringify(value));
 t.diagnostic('asset JSON bytes '+bytes(patch)+' / '+bytes(changed));
 const source=await (await import('node:fs/promises')).readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const merge=(await import('node:vm')).runInNewContext(source.slice(source.indexOf('function mergeStateDelta'),source.indexOf('async function refresh({poll'))+';mergeStateDelta');
 assert.deepEqual(structuredClone(merge(initial,patch)),changed);
 assert.notEqual(changed.revision,initial.revision);
 assert.ok(changed.assets.some(asset=>asset.id===a.id));
 const prices=(await api('/api/admin/overview')).prices;await api('/api/admin/prices','POST',{prices:{...prices,text_visual_direction:0}});
 let p=await api('/api/projects','POST',{kind:'sets',product:'透明杯',evidenceSellingPoints:'杯身透明',brief:'2. 核心卖点\n杯身透明\n\n4. 期望场景\n朋友小聚，搭配分享类餐食\n\n5. 具体参数\n未提供',language:'无文案',assetIds:[a.id],mainCount:1,detailCount:3,planningMode:'smart',textMode:'live',mode:'live',researchEnabled:false,visualReviewEnabled:false},201);
 holdText=true;
 const strategyRequest=api(`/api/projects/${p.id}/strategy`,'POST',{updatedAt:p.updatedAt});
 for(let i=0;!releaseText&&i<200;i++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.ok(releaseText,'strategy request reached model');
 assert.equal((await api(`/api/projects/${p.id}`)).strategyTiming.status,'running');
 holdText=false;releaseText();releaseText=null;
 p=await strategyRequest;
 assert.equal((await api(`/api/projects/${p.id}`)).strategyTiming.status,'succeeded');
 p=await api(`/api/projects/${p.id}/select-strategy`,'POST',{updatedAt:p.updatedAt,selectedId:'a'});
 assert.deepEqual(calls,['strategy'],'selecting why-to-buy must not call photography');
 holdText=true;
 const visualRequest=api(`/api/projects/${p.id}/visual`,'POST',{});
 for(let i=0;!releaseText&&i<200;i++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.ok(releaseText,'visual request reached model');
 assert.equal((await api(`/api/projects/${p.id}`)).visualTiming.status,'running');
 holdText=false;releaseText();releaseText=null;
 p=(await visualRequest).project;
 assert.equal(p.visualTiming.status,'succeeded');
 assert.equal(p.styleDirections[0].sceneComposition,sharedScene);
 assert.equal(p.styleDirections[0].sharedSceneVersion,1);
 assert.deepEqual(calls,['strategy','visual']);assert.equal(p.setsPhotography?.tasks,undefined);
 p=await api(`/api/projects/${p.id}`,'PUT',{...p,selectedStyleDirectionId:p.styleDirections[0].directionUid});
 p=await api(`/api/projects/${p.id}/plan`,'POST',{});
 assert.deepEqual(calls,['strategy','visual','cards']);
 assert.equal(p.cards[0].name,'呈现商品已知外形0');
 assert.equal(p.setsPhotography.sharedScene,sharedScene);
 assert.deepEqual(p.setsPhotography.tasks.map(({scene,camera})=>({scene,camera})),shots);
 assert.deepEqual(p.setsPhotography.tasks[0].props,[{name:'餐盘',basis:['brief-scene']},{name:'背景折面板',basis:[]}]);
 const ids=p.cards.map(c=>c.id),tasks=structuredClone(p.setsPhotography.tasks);
 p=await api(`/api/projects/${p.id}/plan`,'POST',{});assert.deepEqual(p.cards.map(c=>c.id),ids);assert.deepEqual(p.setsPhotography.tasks,tasks);
 assert.deepEqual(calls,['strategy','visual','cards','cards']);
 const originals=p.cards.map(c=>({id:c.id,prompt:c.prompt,copy:c.lockedCopy}));
 const viewState=async(view,prior)=>{
  const headers={'X-State-View':view};
  if(prior)Object.assign(headers,{'X-State-Revision':prior.revision,'X-State-Delta':'1'});
  const reply=await authenticatedFetch(base+'/api/state',{headers});
  assert.equal(reply.status,200);
  return reply.json();
 };
 const homeBefore=await viewState('home'),workBefore=await viewState('workspace',homeBefore);
 assert.equal(homeBefore.projects[0].cards,undefined);
 assert.ok(workBefore.projects[0].cards.length);
 assert.deepEqual(await viewState('workspace',workBefore),{unchanged:true});
 const beforeGeneration=await api('/api/state');
 const result=await api(`/api/projects/${p.id}/generate`,'POST',{updatedAt:p.updatedAt,cardIds:ids},202);
 assert.equal(result.jobs.length,4);
 for(const j of result.jobs){
  const shot=shots[ids.indexOf(j.cardId)];
  assert.ok(j.prompt.includes('整套共用拍摄场景：'+sharedScene));
  assert.ok(j.prompt.includes(shot.scene));assert.ok(j.prompt.includes(shot.camera));
  assert.ok(j.prompt.includes('本图固定拍摄说明'));assert.ok(j.prompt.includes('相机右上方来光'));
  assert.ok(j.prompt.includes('背景折面板'));assert.ok(j.prompt.includes('配饰不得遮挡商品'));assert.ok(j.execution.photographyKey);
 }
 p=await api(`/api/projects/${p.id}`);assert.deepEqual(p.cards.map(c=>({id:c.id,prompt:c.prompt,copy:c.lockedCopy})),originals);assert.equal(calls.at(-1),'cards');
 for(let i=0;i<400;i++){const s=await api('/api/state');const jobs=s.jobs.filter(j=>j.batchId===result.batchId);if(jobs.length===4&&jobs.every(j=>['succeeded','failed'].includes(j.status))){assert.ok(jobs.every(j=>j.status==='succeeded'),JSON.stringify(jobs.map(j=>j.error)));break;}await new Promise(r=>setTimeout(r,50));}
 const update=await deltaFrom(beforeGeneration),full=await api('/api/state');
 assert.equal(update.revision,full.revision);
 assert.deepEqual(structuredClone(merge(beforeGeneration,update)),full);
 for(const [view,prior] of [['home',homeBefore],['workspace',workBefore]]){
  const delta=await viewState(view,prior),snapshot=await viewState(view);
  assert.ok(delta.delta);
  assert.deepEqual(structuredClone(merge(prior,delta)),snapshot);
  assert.equal(snapshot.jobs[0].prompt,undefined);
  assert.equal(snapshot.batches[0].snapshot.kind,'sets');
  assert.equal(snapshot.batches[0].snapshot.cards?.[0]?.prompt,undefined);
  if(view==='workspace')assert.deepEqual(snapshot.projects,full.projects);
  assert.ok(bytes(snapshot)<bytes(full));
 }
 const compact=async id=>(await authenticatedFetch(base+'/api/state',{headers:{'X-State-View':'workspace','X-Project-View':'summary',...(id?{'X-Active-Project':id}:{})}})).json();
 const lite=await compact();
 assert.equal(lite.projects.find(row=>row.id===p.id).summaryOnly,true);
 assert.equal(lite.projects.find(row=>row.id===p.id).cards,undefined);
 assert.deepEqual((await compact(p.id)).projects.find(row=>row.id===p.id),full.projects.find(row=>row.id===p.id));
 const estimate=await api('/api/account/generation-estimate','POST',p);
 assert.equal(estimate.pending,0);
 assert.equal(estimate.taskCount,4);
 const history=await viewState('history');
 assert.equal(history.history.jobs.count,4);
 assert.equal(history.history.batches.count,1);
 assert.equal(history.projects.find(row=>row.id===p.id).cardCount,p.cards.length);
 assert.deepEqual(await viewState('history',history),{unchanged:true});
 const failedPage=await authenticatedFetch(base+'/api/state?status=failed',{headers:{'X-State-View':'history','X-State-Revision':history.revision}}).then(r=>r.json());
 assert.equal(failedPage.history.jobs.count,0);
 assert.equal(failedPage.history.batches.count,1);
 assert.equal(failedPage.jobs.length,4);
 assert.deepEqual((await viewState('workspace',history)).projects,full.projects);
 const sharp=(await import('sharp')).default;
 const original=await sharp({create:{width:1200,height:900,channels:3,background:'red'}}).png().toBuffer();
 const photo=await api('/api/assets','POST',{name:'thumbnail.png',data:'data:image/png;base64,'+original.toString('base64')},201);
 const preview=await authenticatedFetch(base+photo.url+'?thumb');
 assert.equal(preview.headers.get('content-type'),'image/webp');
 const meta=await sharp(Buffer.from(await preview.arrayBuffer())).metadata();
 assert.deepEqual([meta.width,meta.height],[640,480]);
 for(const suffix of ['','?download','?thumb&download']){
  const image=await authenticatedFetch(base+photo.url+suffix);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),original);
 }
 assert.deepEqual(update.delta.batches.rows,full.batches);
 assert.deepEqual(update.delta.jobs.rows.map(j=>j.id).sort(),full.jobs.map(j=>j.id).sort());
 assert.equal(update.delta.jobs.rows.length,4);
 assert.equal(update.delta.batches.rows[0].counts.succeeded,4);
 // Multipart form fields use CRLF on the wire. Compare all other characters.
 const normalize=value=>value.replaceAll('\r\n','\n');
 assert.deepEqual(images.map(normalize).sort(),result.jobs.map(j=>normalize(j.prompt)).sort());
 assert.equal(images.length,4);assert.ok(images.every(s=>s.includes('本图固定拍摄说明')));
 const path='/api/projects/'+p.id;
 p=await api(path,'PUT',{...p,planningMode:'free',freeTypes:[{typeId:'poster',count:1}]});
 const start=calls.length;
 await api(path+'/plan','POST',{},400);
 const failed=await api(path);
 assert.equal(failed.planningStatus,'failed');
 const paid=failed.planningSteps.cards.reservationId;
 await api(path,'PUT',failed);
 rejectReview=false;
 p=await api(path+'/plan','POST',{});
 assert.equal(p.setsPhotography.planReservationId,paid);
 assert.deepEqual(calls.slice(start),['cards','marketing','marketing']);
 rejectReview=true;
 await api(path+'/plan','POST',{},400);
 const again=await api(path);
 assert.notEqual(again.planningSteps.cards.reservationId,paid);
 await api(path,'PUT',{...again,resolution:'2K'});
 rejectReview=false;
 p=await api(path+'/plan','POST',{});
 assert.notEqual(p.setsPhotography.planReservationId,again.planningSteps.cards.reservationId);
 assert.deepEqual(calls.slice(-4),['cards','marketing','cards','marketing']);
});
