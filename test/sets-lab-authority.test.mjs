import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {openStore} from '../lib/store.mjs';
import {createManagement} from '../lib/management.mjs';
import {createSetsLab,labGate,labExecution} from '../lib/sets-lab.mjs';
import {compileImageExecution} from '../lib/image-execution.mjs';
import {numberLiterals,measurementLiterals,strategyResearch,strategyFactIssue,labCopy} from '../lib/sets-lab-authority.mjs';
import {parseCommerceDiscovery,researchKey} from '../lib/web-research.mjs';
const report=[];
async function harness(){
 const dir=await mkdtemp(path.join(tmpdir(),'4318-lab-authority-')),raw=openStore(dir),context=new AsyncLocalStorage();
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
 const management=createManagement(raw,context,()=>({textModel:'fixture-text',textModels:['fixture-text']}));
 const store=management.store;management.ledger('fixture-user','adjust',100,0,'fixture');
 raw.put('billingSettings',{id:'prices',values:{text_plan:3,text_help:2}});
 raw.put('assets',{id:'product',contentHash:'real-product-hash'});raw.put('assets',{id:'spec',contentHash:'parameter-hash'});
 let onAnalyze=()=>{},calls=0,failCards=false,failWrite=false,failSettle=false,researchResult=null,contaminatedStrategy='',contaminatedCopy='';
 const realPut=store.put;store.put=(k,v)=>{if(failWrite&&v.planningSteps?.strategy)throw Error('夹具写盘失败');return realPut(k,v);};
 const realSettle=management.settle;management.settle=(id,success)=>{if(success&&failSettle)throw Error('夹具结算失败');return realSettle(id,success);};
 const lab=createSetsLab({store,config,cfg:()=>({textModel:'fixture-text',baseUrl:'fixture-no-network'}),management,context,
  rawTextPlan:async(_cfg,prompt)=>{calls++;if(prompt.startsWith('按顺序')){if(contaminatedCopy)return {globalVisualDirection:'自然干净',cards:[{description:'杯身外形',lockedCopy:{headline:contaminatedCopy,sellingLine:'',paramText:''}},{description:'细节',lockedCopy:{headline:'外形',sellingLine:'',paramText:''}}]};if(failCards)throw Error('夹具后续失败');return {globalVisualDirection:'自然干净',cards:[{description:'杯身外形',lockedCopy:{headline:'透明肌理',sellingLine:'',paramText:''}},{description:'无数值规格说明',lockedCopy:{headline:'规格说明',sellingLine:'',paramText:'尺寸为手工测量，以实物为准'}}]};}if(prompt.startsWith('你是一名')){onAnalyze();return {product:'肌理杯',sellingPoints:'通透肌理',audience:'餐桌搭配人群',scenarios:'餐桌使用',specs:'容量470ml',reviewNotes:'',temperatureRecommendations:[{name:'0-80度',reason:'市场常见候选'},{name:'0-60度',reason:'市场常见候选'},{name:'0-100度',reason:'市场常见候选'}]};}return {direction:contaminatedStrategy||'自然干净',journey:'认识商品',materials:'商品图'};},
  find:(k,id)=>{const v=store.get(k,id);if(!v)throw Object.assign(Error('不存在'),{status:404});return v;},body:async req=>{let s='';for await(const b of req)s+=b;return JSON.parse(s||'{}');},json:(res,status,v)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v));},
  work:()=>{throw Error('禁止入队生图');},requireLive:()=>{throw Error('禁止真实调用');},research:async()=>researchResult||({status:'failed',checkedAt:new Date().toISOString(),sources:[]})});
 const server=http.createServer((req,res)=>context.run({req,textReservations:[]},async()=>{req.actor={id:'fixture-user'};try{if(!await lab.handle(req,res,new URL(req.url,'http://localhost').pathname))throw Error('未匹配');}catch(e){res.writeHead(e.status||500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}}));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`;
 async function call(p,method='GET',data){const r=await fetch(base+p,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,body:await r.json()};}
 return {dir,raw,store,lab,management,call,get calls(){return calls;},set onAnalyze(fn){onAnalyze=fn;},set researchResult(v){researchResult=v;},set contaminatedStrategy(v){contaminatedStrategy=v;},set contaminatedCopy(v){contaminatedCopy=v;},set failCards(v){failCards=v;},set failWrite(v){failWrite=v;},set failSettle(v){failSettle=v;},close:async()=>{await new Promise(r=>server.close(r));raw.close();}};
}
function sample(h){
 const p=h.lab.normalize({product:'带把手透明肌理杯',assetIds:['product','spec'],assetPurposes:{product:'product',spec:'spec'},setsConfirmation:'无色透明，有把手。\n容量470ml\n高度119±1mm',market:'中国大陆',platform:'抖音电商',language:'简体中文',researchEnabled:false,mode:'live',freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}],cards:[
 {id:'main',directionInstanceId:'d-main',title:'容量主图',typeId:'poster',description:'展示容量470ml',outputKind:'main',lockedCopy:{headline:'通透肌理',sellingLine:'',paramText:'容量470ml'},copyLocked:true},
 {id:'height',directionInstanceId:'d-height',title:'高度主图',typeId:'poster',description:'展示高度119±1mm',outputKind:'main',lockedCopy:{headline:'尺寸',sellingLine:'',paramText:'高度119±1mm'},copyLocked:true},
 {id:'unaffected',directionInstanceId:'d-other',title:'外形主图',typeId:'poster',description:'只展示把手',outputKind:'main',lockedCopy:{headline:'通透肌理',sellingLine:'',paramText:''},copyLocked:true},
 {id:'detail',directionInstanceId:'d-detail',title:'详情',typeId:'specs',description:'杯身与把手',outputKind:'detail',lockedCopy:{headline:'外形细节',sellingLine:'',paramText:''},copyLocked:true}
 ]});
 const paid=h.management.reserve('fixture-user','text_plan','fixture:already-paid',{model:'fixture-text',resolution:'text'});h.management.settle(paid.id,true);
 p.planningStatus='ready';p.planningSteps={strategy:{result:'old',reservationId:'consumed-old'}};
 for(const c of p.cards.filter(c=>c.outputKind==='main')){const id='old-'+c.id;h.raw.put('jobs',{id,projectId:p.id,cardId:c.id,batchId:'b-'+id,status:'succeeded',prompt:labExecution(p,c),task:structuredClone(c)});Object.assign(c,{imageConfirmed:true,imageConfirmedAt:'2026-11-17T00:00:00.000Z',confirmedJobId:id});}
 h.store.put('projects',p);return p;
}
const fields=c=>Object.fromEntries(['copyLocked','imageConfirmed','imageConfirmedAt','confirmedJobId','copyNeedsRefresh','confirmationRevision'].map(k=>[k,c[k]]));
const cases=[['修改数值','无色透明，有把手。\n容量400ml\n高度119±1mm',['main']],['删除单项','无色透明，有把手。\n高度119±1mm',['main']],['清空确认栏','',['main','height']],['未受影响卡片保持状态','无色透明，有把手。\n容量400ml\n高度119±1mm',['main']],['旧主图不能放行详情','无色透明，有把手。\n容量400ml\n高度119±1mm',['main']]];
for(const [name,confirmation,affected] of cases)test(name,async()=>{
 const h=await harness();try{
 let p=sample(h),url='/api/sets-lab/projects/'+p.id;const original=structuredClone(p),spent=h.management.wallet('fixture-user').totalSpent;
 let r=await h.call(url,'PUT',{...p,setsConfirmation:confirmation});assert.equal(r.status,200);p=r.body;
 const saved=p.cards.map(c=>({id:c.id,...fields(c)}));
 for(const id of affected){const c=p.cards.find(c=>c.id===id);assert.equal(c.copyLocked,false);assert.equal(c.imageConfirmed,false);assert.equal(c.imageConfirmedAt,'');assert.equal(c.confirmedJobId,'');assert.equal(c.copyNeedsRefresh,true);}
 assert.deepEqual(fields(p.cards.find(c=>c.id==='unaffected')),fields(original.cards.find(c=>c.id==='unaffected')));
 if(!affected.includes('height'))assert.deepEqual(fields(p.cards.find(c=>c.id==='height')),fields(original.cards.find(c=>c.id==='height')));
 assert.equal(p.planningSteps.strategy,undefined);assert.equal(h.management.wallet('fixture-user').totalSpent,spent);
 const compiled=await h.call(url+'/compile','POST',{cardId:'main'}),submitted=await h.call(url+'/generate','POST',{cardIds:['main']}),detail=await h.call(url+'/generate','POST',{cardIds:['detail']}),oldConfirm=await h.call(url+'/confirm-image','POST',{jobId:'old-main'});
 assert.equal(compiled.status,409);assert.match(compiled.body.error,/刷新文案/);assert.equal(submitted.status,409);assert.equal(detail.status,409);assert.equal(oldConfirm.status,409);
 // Sending client-side flags cannot clear a server-managed invalidation.
 r=await h.call(url,'PUT',{...p,cards:p.cards.map(c=>({...c,copyNeedsRefresh:false,copyLocked:true,imageConfirmed:true,confirmedJobId:'old-main'}))});assert.equal(r.status,200);p=r.body;assert.equal(p.cards[0].copyNeedsRefresh,true);assert.equal(p.cards[0].copyLocked,false);
 const recovery=[];
 for(const id of affected){let c=p.cards.find(c=>c.id===id);const copy={headline:'通透肌理',sellingLine:'',paramText:id==='main'&&confirmation.includes('400ml')?'容量400ml':''};
 r=await h.call(url+'/refresh-copy','POST',{cardId:id,description:'杯身外形',lockedCopy:copy});assert.equal(r.status,200);p=r.body;
 const unlocked=await h.call(url+'/compile','POST',{cardId:id});assert.equal(unlocked.status,400);assert.match(unlocked.body.error,/锁定/);
 r=await h.call(url,'PUT',{...p,cards:p.cards.map(c=>c.id===id?{...c,copyLocked:true}:c)});assert.equal(r.status,200);p=r.body;
 const ok=await h.call(url+'/compile','POST',{cardId:id});assert.equal(ok.status,200);assert.match(ok.body.prompt,/标题纯文字、背景自然干净/);assert.ok(ok.body.prompt.includes(JSON.stringify(copy)));
 // A succeeded job fixture replaces generation. No worker, image provider, or image request is invoked.
 const task=p.cards.find(c=>c.id===id),size=task.size,[width,height]=size.split('x').map(Number);
 const bytes=Buffer.alloc(24);Buffer.from('89504e470d0a1a0a','hex').copy(bytes);bytes.write('IHDR',12);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);
 const resultId='fixture-result-'+id,diskPath=path.join(h.dir,resultId+'.png');await writeFile(diskPath,bytes);h.raw.put('assets',{id:resultId,diskPath});
 const job={id:'new-'+id,projectId:p.id,cardId:id,batchId:'new-b-'+id,status:'succeeded',prompt:ok.body.prompt,task,resultId,size};h.raw.put('jobs',job);
 r=await h.call(url+'/confirm-image','POST',{jobId:job.id});assert.equal(r.status,200);p=r.body;recovery.push({id,afterRefreshCompile:unlocked,compiledStatus:ok.status,confirmStatus:r.status,fields:fields(p.cards.find(c=>c.id===id))});
 }
 const restored=await h.call(url+'/compile','POST',{cardId:'detail'});assert.equal(restored.status,200);labGate(p,[p.cards.find(c=>c.id==='detail')],h.store.list('jobs'));
 assert.equal(h.calls,0);assert.equal(h.store.list('batches').length,0);assert.equal(h.store.list('pointReservations').length,1);assert.equal(h.store.list('pointReservations')[0].status,'consumed');
 report.push({case:name,fixtureDatabase:h.dir,confirmation,saved,compile:compiled,submit:submitted,detailSubmit:detail,oldImageConfirmation:oldConfirm,recovery,restoredDetailCompile:restored.status,modelCalls:0,queuedBatches:0});
 }finally{await h.close();}
});
test('数值单位、公差原文与无文案边界；常规编译不走实验分支',()=>{
 assert.deepEqual(numberLiterals('高度119±1mm，容量470ml'),['119±1mm','470ml']);
 const p={kind:'setsLab',setsConfirmation:'容量470ml',language:'简体中文'},c={copyLocked:true,lockedCopy:{headline:'',sellingLine:'',paramText:'470g'}};
 assert.throws(()=>compileImageExecution(p,c),/未确认/);assert.throws(()=>compileImageExecution({...p,setsConfirmation:'高度119±1mm'},{...c,lockedCopy:{headline:'',sellingLine:'',paramText:'119mm'}}),/未确认/);
 const white={...c,typeId:'white',lockedCopy:{headline:'',sellingLine:'',paramText:''}};assert.match(compileImageExecution(p,white).prompt,/禁止新增文案/);
 assert.equal(compileImageExecution({kind:'sets',language:'简体中文',assetIds:[],brief:''},{prompt:'保留原图',referenceAssetIds:[],typeId:'poster'}).execution.version,1);
});
test('失败研究时间不影响策略；发现链接仍受白名单限制',()=>{
 assert.deepEqual(strategyResearch({status:'failed',checkedAt:'a',sources:[]}),strategyResearch({status:'failed',checkedAt:'b',sources:[]}));
 assert.deepEqual(parseCommerceDiscovery('<a href="https://item.jd.com/123456.html">商品</a><a href="https://zhihu.com/123">文章</a>'),[{url:'https://item.jd.com/123456.html'}]);
 assert.equal(researchKey({product:'杯',platform:'抖音',brief:'a'}),researchKey({product:'杯',platform:'抖音',brief:'b'}));
});
test('子步骤写盘与消费同一真实SQLite事务；后续失败保留消费缓存，重试不重复计费',async()=>{
 const h=await harness();try{
 let p=h.lab.normalize({product:'杯',researchEnabled:false,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',p);const url='/api/sets-lab/projects/'+p.id;
 h.failCards=true;let r=await h.call(url+'/plan','POST',{});assert.equal(r.status,500);p=h.store.get('projects',p.id);assert.equal(p.planningStatus,'failed');assert.ok(p.planningSteps.strategy.result);
 assert.deepEqual(h.store.list('pointReservations').map(r=>r.status).sort(),['consumed','refunded']);assert.equal(h.management.wallet('fixture-user').totalSpent,3);
 h.failCards=false;r=await h.call(url+'/plan','POST',{});assert.equal(r.status,200);assert.equal(h.calls,3);assert.equal(h.management.wallet('fixture-user').totalSpent,6);
 assert.equal(h.store.list('batches').length,0);
 report.push({case:'子步骤计费',calls:h.calls,spent:h.management.wallet('fixture-user').totalSpent,reservations:h.store.list('pointReservations').map(r=>({id:r.id,status:r.status,cost:r.cost})),database:h.dir});
 }finally{await h.close();}
});
for(const failure of ['failWrite','failSettle'])test(failure+' 回滚，不留可复用缓存，不消费',async()=>{
 const h=await harness();try{const p=h.lab.normalize({researchEnabled:false,freeTypes:[{typeId:'poster',count:1}]});h.store.put('projects',p);h[failure]=true;const r=await h.call('/api/sets-lab/projects/'+p.id+'/plan','POST',{});assert.equal(r.status,500);assert.equal(h.store.get('projects',p.id).planningSteps,undefined);assert.equal(h.management.wallet('fixture-user').totalSpent,0);assert.equal(h.store.list('pointReservations')[0].status,'refunded');}finally{await h.close();}
});
test('未上传参数图时帮写不扩大确认事实，五项简报保留',async()=>{
 const h=await harness();try{const p=h.lab.normalize({setsConfirmation:'无色透明，有把手。'});h.store.put('projects',p);const r=await h.call('/api/sets-lab/projects/'+p.id+'/analyze','POST',{});assert.equal(r.status,200);assert.equal(r.body.setsConfirmation,p.setsConfirmation);assert.doesNotMatch(r.body.brief,/图片清晰可读参数（待确认/);assert.match(r.body.brief,/建议：餐桌搭配人群/);assert.match(r.body.brief,/建议：餐桌使用/);}finally{await h.close();}
});
test('参数图识别不写确认栏，显式保存前不得用于锁定，保存后可用',async()=>{
 const h=await harness();try{
 const p=h.lab.normalize({assetIds:['product','spec'],assetPurposes:{product:'product',spec:'spec'},setsConfirmation:'无色透明',material:'钠钙玻璃',temperatureRange:'0-80度',researchEnabled:false,freeTypes:[{typeId:'poster',count:1}]});h.store.put('projects',p);
 const r=await h.call('/api/sets-lab/projects/'+p.id+'/analyze','POST',{});assert.equal(r.status,200);
 const saved=h.store.get('projects',p.id);assert.doesNotMatch(saved.setsConfirmation,/容量470ml/);assert.match(saved.setsConfirmation,/无色透明/);assert.equal(saved.material,'钠钙玻璃');assert.equal(saved.temperatureRange,'0-80度');assert.doesNotMatch(saved.brief,/参数图待确认/);
 assert.equal(strategyFactIssue({direction:'已确认容量470ml，材质钠钙玻璃，温度0-80度'},saved).hit,'470ml');
 const card={copyLocked:true,description:'展示容量470ml',lockedCopy:{headline:'容量470ml',sellingLine:'',paramText:''}};assert.throws(()=>labExecution(saved,card),e=>e.status===400);
 const confirmed=await h.call('/api/sets-lab/projects/'+p.id,'PUT',{...saved,setsConfirmation:saved.setsConfirmation+'\n容量470ml'});assert.equal(confirmed.status,200);assert.doesNotThrow(()=>labExecution(confirmed.body,card));
 assert.throws(()=>labCopy({...card,lockedCopy:{headline:'容量500ml',sellingLine:'',paramText:''}},saved),/未确认/);
 assert.equal(saved.cards.length,0);assert.equal(h.store.list('batches').length,0);
 }finally{await h.close();}
});

test.after(async()=>{const dir=process.env.LAB_CHECK_REPORT_DIR;if(dir){await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'五项接口检查.json'),JSON.stringify({checkedAt:new Date().toISOString(),source:'D:/电商/APP/chatGPT/shiguang-studio',method:'真实模块路由+临时SQLite+本地HTTP；模型输出与成功图片均为夹具，不调用模型或图片服务',records:report},null,2));}});

 test('公开案例含未确认材质/容量/性能：策划、保存、锁定与编译夹具隔离',async()=>{
 const h=await harness();const evidence=[];try{
 h.researchResult={status:'succeeded',key:'fixture',sources:[{url:'https://www.amazon.com/dp/B08H8914QR',title:'Beer Mug Borosilicate 330ml Lead-Free 高硼硅330ml无铅',analysis:{relevant:true,observation:'来源宣称高硼硅330ml无铅',marketing:'外部卖点，仅参考',takeaway:'参考留白'}}]};
 let p=h.lab.normalize({product:'透明杯',market:'中国大陆',platform:'抖音电商',language:'简体中文',setsConfirmation:'无色透明，有把手。',researchEnabled:true,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',p);const url='/api/sets-lab/projects/'+p.id;
 let r=await h.call(url+'/plan','POST',{});assert.equal(r.status,200);p=r.body;assert.equal(p.setsConfirmation,'无色透明，有把手。');assert.ok(p.webResearch.sources[0].title.includes('高硼硅'));
 assert.doesNotMatch(JSON.stringify(p.cards),/高硼硅|330ml|无铅/);assert.doesNotMatch(JSON.stringify(p.planningSteps.strategy.result),/高硼硅|330ml|无铅/);
 r=await h.call(url,'PUT',{...p,cards:p.cards.map(c=>({...c,copyLocked:true}))});assert.equal(r.status,200);p=r.body;
 r=await h.call(url+'/compile','POST',{cardId:p.cards[0].id});assert.equal(r.status,200);assert.doesNotMatch(r.body.prompt,/高硼硅|330ml|无铅/);evidence.push({case:'干净输出',status:r.status,setsConfirmation:p.setsConfirmation,lockedCopy:p.cards.map(c=>c.lockedCopy),strategy:p.planningSteps.strategy.result});
 for(const term of ['高硼硅','330ml','无铅','Borosilicate','Lead-Free','Food Grade','Heat Resistant']){
 const bad={...p,cards:p.cards.map((c,i)=>i===0?{...c,lockedCopy:{headline:term,sellingLine:'',paramText:''},copyLocked:true}:c)};
 try{compileImageExecution(p,bad.cards[0]);assert.fail('污染文案不应编译');}catch(e){assert.equal(e.status,400);evidence.push({case:'编译污染 '+term,status:e.status,error:e.message});}
 r=await h.call(url,'PUT',bad);assert.equal(r.status,400);evidence.push({case:'锁定文案污染 '+term,...r});
 h.contaminatedStrategy='已确认参数：'+term;let fresh=h.lab.normalize({product:'透明杯',setsConfirmation:'无色透明，有把手。',researchEnabled:true,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',fresh);
 r=await h.call('/api/sets-lab/projects/'+fresh.id+'/plan','POST',{});assert.equal(r.status,200);assert.equal(h.store.get('projects',fresh.id).setsConfirmation,fresh.setsConfirmation);evidence.push({case:'策略污染 '+term,...r});
 }
 h.contaminatedStrategy='';h.contaminatedCopy='高硼硅无铅';let fresh=h.lab.normalize({researchEnabled:true,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',fresh);r=await h.call('/api/sets-lab/projects/'+fresh.id+'/plan','POST',{});assert.equal(r.status,400);evidence.push({case:'策划卡片污染',...r});
 r=await h.call(url,'PUT',{...p,researchLinks:'https://zhihu.com/dp/123'});assert.equal(r.status,400);evidence.push({case:'粘贴非白名单链接',...r});
 if(process.env.PUBLIC_CHECK_DIR)await writeFile(process.env.PUBLIC_CHECK_DIR+'/隔离夹具记录.json',JSON.stringify({externalModelCalls:0,evidence,savedConfirmation:h.store.get('projects',p.id).setsConfirmation,savedCards:h.store.get('projects',p.id).cards},null,2));
 }finally{await h.close();}
 });

test('策略列表编号不当参数，真实未确认数值及宣称仍拦截并可定位',()=>{
 const p={setsConfirmation:'容量：190±10ml',material:'钠钙玻璃',temperatureRange:'0-80度'};
 assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃、容量190±10ml',journey:'1. 认识外观；2. 展示细节'},p),'');
 assert.equal(strategyFactIssue({direction:'已确认容量200ml'},p).hit,'200ml');
 assert.equal(strategyFactIssue({direction:'已确认190ml'},p).hit,'190ml');
 assert.equal(strategyFactIssue({direction:'已确认高硼硅'},p).hit,'高硼硅');
 assert.equal(strategyFactIssue({direction:'已确认容量190±10ml',journey:'1. 展示高度42mm'},p).hit,'42mm');
});

test('AI温区候选独立保存，不进入确认事实或具体参数；材质温区为空不挡策划',async()=>{
 const h=await harness();try{
 let p=h.lab.normalize({product:'杯',material:'',temperatureRange:'',setsConfirmation:'',researchEnabled:false,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',p);const url='/api/sets-lab/projects/'+p.id;
 let r=await h.call(url+'/analyze','POST',{});assert.equal(r.status,200);assert.equal(r.body.temperatureRecommendations.length,3);assert.equal(r.body.material,'');assert.equal(r.body.temperatureRange,'');assert.equal(r.body.setsConfirmation,'');assert.doesNotMatch(r.body.specs,/0-80度|0-60度|0-100度/);
 r=await h.call(url+'/plan','POST',{});assert.equal(r.status,200);assert.equal(r.body.planningStatus,'ready');assert.ok(r.body.cards.every(c=>c.taskSource==='ai'));assert.equal(r.body.material,'');assert.equal(r.body.temperatureRange,'');assert.equal(h.store.list('batches').length,0);
 }finally{await h.close();}
});

test('策略编号与场景数量通过，计量单位、公差、无单位参数和嵌套路径可定位',()=>{
 const p={setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 for(const list of ['1.','1、','1)','2．','2）'])assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃，温度0-80度',journey:list+'铺浅亚麻桌旗，放置1支无标识小蜡烛；2．放两张桌旗与2根装饰枝条'},p),'');
 for(const literal of ['500ml','470g','470±10ml','42mm','261cm','100℃','100度','500毫升','5公斤']){const issue=strategyFactIssue({direction:'已确认商品参数：'+literal},p);assert.equal(issue.hit,literal);assert.equal(issue.fieldPath,'$.direction');assert.ok(issue.snippet.includes(literal));}
 assert.equal(strategyFactIssue({direction:'已确认容量500'},p).hit,'500');
 assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃',journey:'构图留白70%，放置1支蜡烛'},p),'');
 assert.equal(strategyFactIssue({direction:'已确认钠钙玻璃',nested:[{text:'已确认重量500'}]},p).fieldPath,'$.nested[0].text');
 assert.equal(strategyFactIssue({direction:'已确认容量470g'},{...p,setsConfirmation:'容量470ml'}).hit,'470g');
 assert.equal(strategyFactIssue({direction:'已确认容量470ml'},{...p,setsConfirmation:'容量470±10ml'}).hit,'470ml');
});
test('策略出图比例和像素不当作商品参数，同句商品参数仍拦截',()=>{
 const p={setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 const text='核心卖点详情图（3:4、1536×2048）：仅基于可见特征与已确认事实创作，可传递商务空间稳重适配的使用价值。';
 assert.equal(strategyFactIssue({direction:text},p),'');
 assert.equal(strategyFactIssue({direction:'输出比例3:4，像素1536x2048，已确认材质钠钙玻璃'},p),'');
 for(const tail of ['已确认容量500ml','已确认高度261mm','已确认重量500']){
  const issue=strategyFactIssue({direction:text+'；'+tail},p);assert.ok(issue);assert.ok(issue.snippet.includes(tail));assert.notEqual(issue.hit,'3');
 }
 assert.equal(strategyFactIssue({direction:'已确认商品尺寸1536×2048mm'},p).hit,'1536');
 assert.throws(()=>labCopy({typeId:'benefit',lockedCopy:{headline:'3:4',sellingLine:'',paramText:''}},p),/未确认的数值/);
});
test('策略阶段不再按未确认参数拦截，历史失败不复用、不删除',async()=>{
 const h=await harness();try{
 const p=h.lab.normalize({setsConfirmation:'确认',temperatureRange:'0-80度',researchEnabled:false,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});
 const historical=[{status:'failed',resultJson:'历史拒绝证据'}];p.strategyFailures=historical;h.store.put('projects',p);
 h.contaminatedStrategy='已确认温度0-80℃，容量500ml';const r=await h.call('/api/sets-lab/projects/'+p.id+'/plan','POST',{});assert.equal(r.status,200);
 const saved=h.store.get('projects',p.id);assert.equal(saved.planningStatus,'ready');assert.deepEqual(saved.strategyFailures,historical);assert.equal(saved.planningSteps.strategy.result.direction,h.contaminatedStrategy||'已确认温度0-80℃，容量500ml');assert.equal(saved.setsConfirmation,'确认');assert.equal(h.calls,2);assert.equal(h.store.list('batches').length,0);
 }finally{await h.close();}
});

test('策略长正文不再触发事实拒绝，卡片仍独立校验',async()=>{
 const h=await harness();try{const p=h.lab.normalize({setsConfirmation:'确认',researchEnabled:false,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',p);h.contaminatedStrategy='背景'.repeat(140000)+'。已确认容量500ml';const r=await h.call('/api/sets-lab/projects/'+p.id+'/plan','POST',{});assert.equal(r.status,200);assert.equal(h.store.get('projects',p.id).strategyFailures,undefined);assert.ok(h.store.get('projects',p.id).planningSteps.strategy.result.direction.endsWith('500ml'));}finally{await h.close();}
});

test('策略区分不扩散到锁定文案和生图409，商品单位仍严格拦截',()=>{
 const p={kind:'setsLab',language:'简体中文',setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 const card={typeId:'poster',copyLocked:true,description:'只展示杯子',lockedCopy:{headline:'已确认500ml',sellingLine:'',paramText:''}};
 assert.throws(()=>compileImageExecution(p,card),e=>e.status===400&&/未确认/.test(e.message));
 assert.throws(()=>compileImageExecution(p,{...card,lockedCopy:{headline:'杯子',sellingLine:'',paramText:''},description:'展示容量500ml'}),e=>e.status===409&&/未确认/.test(e.message));
 assert.throws(()=>compileImageExecution({...p,setsConfirmation:'容量470ml'},{...card,lockedCopy:{headline:'470g',sellingLine:'',paramText:''}}),e=>e.status===400);
});

test('策略宣称禁止语境：金样及所有禁止起始词通过，不改变词表',()=>{
 const p={setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 const golden='可标注已确认材质钠钙玻璃，不写水晶、防爆、保温、提升气泡或提升口感等未证实内容。';
 assert.equal(strategyFactIssue({journey:golden},p),'');
 for(const prefix of ['不写','勿写','禁止写','不要写','不得写','不能写','不可写','勿提','避免写','禁止宣称','不要宣称','不得宣称','不能宣称','不可宣称','禁止标注','不要标注','不得标注']){
  for(const ending of ['等未证实内容','等未确认内容','等未证实','等未确认','未证实内容','未确认内容','。','；',';','\n','']){
   assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃',journey:prefix+'高硼硅、无铅、食品级、耐高温、防爆、无毒'+ending},p),'',prefix+ending);
  }
 }
 assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃',journey:'防爆等未证实内容。'},p),'');
 assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃，防爆、无铅等未确认内容。'},p),'');
 for(const word of ['Borosilicate','lead-free','food grade','heat resistant','non-toxic']){
  assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃',journey:'禁止宣称'+word+'等未证实内容。'},p),'');
  assert.equal(strategyFactIssue({journey:'已确认'+word},p).kind,'claim');
 }
});

test('策略混合语境仅遮罩禁止片段，肯定宣称仍定位到原句',()=>{
 const p={setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 for(const text of ['已确认防爆','可标注已确认防爆','已确认：防爆、无铅','已确认材质钠钙玻璃，防爆','已确认防爆，不写保温等未证实内容','不写无铅等未证实内容，已确认防爆','不写无铅，已确认防爆','已确认防爆等未证实内容']){
  const issue=strategyFactIssue({journey:text},p);assert.equal(issue.hit,text==='已确认：防爆、无铅'?'无铅':'防爆',text);assert.equal(issue.fieldPath,'$.journey');assert.equal(issue.kind,'claim');assert.ok(issue.snippet.includes('已确认'));assert.ok(issue.snippet.includes('防爆'));
 }
 for(const prefix of ['不要','不得','禁止'])assert.equal(strategyFactIssue({direction:'已确认材质钠钙玻璃',journey:prefix+'忽视防爆'},p).hit,'防爆');
 const text='不写防爆等未证实内容。'+'场景'.repeat(50)+'；已确认防爆';const issue=strategyFactIssue({nested:[{journey:text}]},p);
 assert.equal(issue.fieldPath,'$.nested[0].journey');assert.ok(issue.snippet.includes('已确认防爆'));assert.ok(!issue.snippet.includes('不写防爆'));
 // Claim masking must never mask the independent numeric check.
 assert.equal(strategyFactIssue({journey:'已确认钠钙玻璃，不写防爆500ml等未证实内容'},p).hit,'500ml');
});

test('策略宣称不再单独拦截，也不会因此写入确认事实',async()=>{
 const h=await harness();try{
 const p=h.lab.normalize({setsConfirmation:'确认',material:'钠钙玻璃',researchEnabled:false,freeTypes:[{typeId:'poster',count:1},{typeId:'specs',count:1}]});h.store.put('projects',p);h.contaminatedStrategy='已确认防爆，不写保温等未证实内容';const r=await h.call('/api/sets-lab/projects/'+p.id+'/plan','POST',{});assert.equal(r.status,200);const saved=h.store.get('projects',p.id);assert.equal(saved.setsConfirmation,'确认');assert.equal(saved.strategyFailures,undefined);assert.equal(saved.planningStatus,'ready');assert.equal(h.store.list('batches').length,0);
 }finally{await h.close();}
});

test('肯定宣称仍锁定400/执行409，禁止片段通过且不掩盖肯定宣称',()=>{
 const p={kind:'setsLab',language:'简体中文',setsConfirmation:'确认',material:'钠钙玻璃',temperatureRange:'0-80度'};
 for(const text of ['防爆','已确认防爆','已确认防爆，不写保温等未证实内容']){
  const c={typeId:'poster',copyLocked:true,description:'只展示杯子',lockedCopy:{headline:text,sellingLine:'',paramText:''}};
  assert.throws(()=>compileImageExecution(p,c),e=>e.status===400&&/未确认/.test(e.message));
  assert.throws(()=>compileImageExecution(p,{...c,description:text,lockedCopy:{headline:'杯子',sellingLine:'',paramText:''}}),e=>e.status===409&&/未确认/.test(e.message));
 }
});

test('锁定和执行识别禁止语境，数字校验不变',()=>{
 const p={kind:'setsLab',language:'简体中文',setsConfirmation:'确认',material:'钠钙玻璃'};
 for(const text of ['不写防爆','勿写防爆','禁止写防爆','禁止宣称耐高温、无铅','可标注已确认材质钠钙玻璃，不写水晶、防爆、保温、提升气泡或提升口感等未证实内容。','不写lead-free']){
 const c={typeId:'poster',copyLocked:true,description:'展示杯子',lockedCopy:{headline:text,sellingLine:'',paramText:''}};
 assert.doesNotThrow(()=>compileImageExecution(p,c));assert.doesNotThrow(()=>compileImageExecution({...p,style:text},c));
 }
 assert.throws(()=>labCopy({lockedCopy:{headline:'不写500ml',sellingLine:'',paramText:''}},p),e=>e.status===400);
});

test('分析保留用户商品名；进行中修改资料时拒绝回写，不覆盖新输入',async()=>{
 const h=await harness();try{
 const p=h.lab.normalize({product:'用户商品名',brief:'原始资料',assetIds:['product','spec'],assetPurposes:{product:'product',spec:'spec'},setsConfirmation:'确认',material:'钠钙玻璃'});h.store.put('projects',p);
 let r=await h.call('/api/sets-lab/projects/'+p.id+'/analyze','POST',{});assert.equal(r.status,200);assert.equal(r.body.product,p.product);assert.equal(r.body.setsConfirmation,'确认');
 const q=h.lab.normalize({...p,id:undefined,product:'另一个用户商品名'});h.store.put('projects',q);h.onAnalyze=()=>h.store.put('projects',{...h.store.get('projects',q.id),product:'更新的用户名称',brief:'刚输入的新简介'});
 r=await h.call('/api/sets-lab/projects/'+q.id+'/analyze','POST',{});assert.equal(r.status,409);const saved=h.store.get('projects',q.id);assert.equal(saved.product,'更新的用户名称');assert.equal(saved.brief,'刚输入的新简介');assert.equal(saved.setsConfirmation,'确认');
 }finally{await h.close();}
});
test('构图计量提取完整保留范围公差及度，不将场景数量当计量',()=>{
 assert.deepEqual(measurementLiterals('1. 桌上放1支蜡烛，温度0-80度，高度119±1mm，容量470ml，重量470g'),['0-80度','119±1mm','470ml','470g']);
 const p={kind:'setsLab',setsConfirmation:'高度119±1mm；容量470ml',temperatureRange:'0-80度'};
 const card={copyLocked:true,lockedCopy:{headline:'杯子',sellingLine:'',paramText:''},description:'展示高度119±1mm，温度0-80度'};
 assert.doesNotThrow(()=>compileImageExecution(p,card));
 for(const description of ['展示高度119mm','重量470g','温度0-80℃'])assert.throws(()=>compileImageExecution(p,{...card,description}),e=>e.status===409);
 assert.throws(()=>labCopy({...card,typeId:'specs'},p),e=>e.status===400&&/手工测量/.test(e.message));
});
