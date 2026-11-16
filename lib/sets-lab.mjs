import {createHash,randomUUID} from 'node:crypto';
import {galleryFields,normalizeTask,productAssetIds,presetPlan,snapshotBatch} from './gallery.mjs';
import {productBriefPrompt,formatProductBrief,visualStylePrompt,formatStyleDirections} from './product-brief.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const now=()=>new Date().toISOString();
const cut=(v,n=12000)=>String(v??'').slice(0,n);
export const labFacts=p=>({setsConfirmation:p.setsConfirmation||'',material:p.material||'',temperatureRange:p.temperatureRange||''});
export const fingerprint=value=>createHash('sha256').update(JSON.stringify(value??null)).digest('hex');
export function labCopy(c,p){
 if(!c.lockedCopy||['headline','sellingLine','paramText'].some(k=>typeof c.lockedCopy[k]!=='string'))fail(400,'每张图需要完整的锁定文案字段，请先重新策划或补齐文案。');
 if((c.typeId==='white'||p.language==='无文案')&&Object.values(c.lockedCopy).some(Boolean))fail(400,'白底图和无文案模式的三个文案字段必须留空。');
 return c.lockedCopy;
}
export function labGate(p,cards,jobs){
 if(cards.some(c=>c.outputKind==='detail')){
  const mains=p.cards.filter(c=>c.selected&&c.outputKind==='main');
  for(const c of mains){const j=jobs.filter(j=>j.projectId===p.id&&j.cardId===c.id&&!j.textEdit).at(-1);if(!c.imageConfirmed||!j||j.status!=='succeeded'||c.confirmedJobId!==j.id)fail(409,'请先生成并确认所有已选主图，再生成详情图。');}
 }
 cards.forEach(c=>{labCopy(c,p);if(!c.copyLocked)fail(400,'请先逐张锁定文案。');});
}
export function labExecution(p,c){
 const copy=labCopy(c,p);
 return `商品外观严格以商品参考图为准，保持形状、颜色、结构和标识。不猜测背面、材质、工艺、认证或性能。\n唯一确认事实：${JSON.stringify(labFacts(p))}\n视觉系统：${p.style||''}\n整套指导：${p.globalVisualDirection||''}\n本图主题与构图：${c.description}\n类型：${c.cateName}；市场：${p.market}；平台：${p.platform}；语言：${p.language}。\n标题纯文字、背景自然干净。仅逐字排版以下锁定文案，不改写、不扩写、不新增文字：${JSON.stringify(copy)}\n三个字段全空时禁止新增文案。白底图背景必须纯白。参数图含尺寸时，系统默认强制加入：尺寸为手工测量，以实物为准。`;
}
export function createSetsLab({store,config,cfg,management,context,rawTextPlan,find,body,json,work,requireLive,research}){
 const get=id=>{const p=find('projects',id);if(p.kind!=='setsLab')fail(400,'该企划不属于策略实验版。');return p;};
 function normalize(b,old={}){
  if(old.kind&&old.kind!=='setsLab'||b.kind&&b.kind!=='setsLab')fail(400,'不能跨模块修改企划类型。');
  if(old.planningStatus==='running')fail(409,'策划进行中，请等待完成后再修改。');
  const assetIds=[...new Set(b.assetIds??old.assetIds??[])];if(assetIds.length>6)fail(400,'最多添加 6 张素材。');assetIds.forEach(k=>{if(find('assets',k).deleted)fail(400,'素材已删除。');});
  const p={...old,...Object.fromEntries(['name','product','brief','style','material','temperatureRange','setsConfirmation','specialRequirements','selectedStyleDirectionId','globalVisualDirection','market','platform','language','ratio','mode'].map(k=>[k,cut(b[k]??old[k]??'',k==='temperatureRange'?120:12000)])),id:old.id||randomUUID(),kind:'setsLab',assetIds,quality:'high',createdAt:old.createdAt||now(),updatedAt:now()};
  p.market=config.markets[p.market]?p.market:'中国大陆';p.platform=config.markets[p.market].includes(p.platform)?p.platform:config.markets[p.market][0];p.language=config.languages.includes(p.language)?p.language:config.languages[0];p.ratio=config.ratios.includes(p.ratio)?p.ratio:'1:1';p.mode=p.mode==='live'?'live':'demo';
  Object.assign(p,galleryFields({...old,...b,kind:'setsLab',assetIds,planningMode:'free',executionMode:b.executionMode??old.executionMode??'confirm'},old,config));
  p.freeTypes??=[{id:'poster-default',typeId:'poster',name:'营销主图海报',outputKind:'main',count:1},{id:'specs-default',typeId:'specs',name:'规格参数图',outputKind:'detail',count:1}];
  p.cards=(b.cards??old.cards??[]).slice(0,25).map((c,i)=>{const previous=old.cards?.find(x=>x.id===c.id),task=normalizeTask(c,i,p,config);const same=previous&&fingerprint({...task,selected:true})===fingerprint({...normalizeTask(previous,i,p,config),selected:true})&&fingerprint(c.lockedCopy)===fingerprint(previous.lockedCopy);return {...task,lockedCopy:c.lockedCopy?Object.fromEntries(['headline','sellingLine','paramText'].filter(k=>typeof c.lockedCopy[k]==='string').map(k=>[k,cut(c.lockedCopy[k],2000)])):undefined,copyLocked:c.copyLocked===true,imageConfirmed:same&&previous.imageConfirmed===true,imageConfirmedAt:same?previous.imageConfirmedAt||'':'',confirmedJobId:same?previous.confirmedJobId||'':''};});
  if(new Set(p.cards.map(c=>c.id)).size!==p.cards.length)fail(400,'卡片标识重复。');
  if(old.id&&fingerprint([labFacts(p),p.assetIds,p.assetPurposes,p.style,p.globalVisualDirection,p.market,p.platform,p.language,p.mainRatio,p.detailRatio,p.resolution])!==fingerprint([labFacts(old),old.assetIds,old.assetPurposes,old.style,old.globalVisualDirection,old.market,old.platform,old.language,old.mainRatio,old.detailRatio,old.resolution]))p.cards=p.cards.map(c=>({...c,copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''}));
  return p;
 }
 async function step(req,res,p,key,prompt,assets,parse){
  const settings=cfg(),deps=fingerprint({prompt,assets:assets.map(a=>({id:a.id,hash:a.contentHash||a.filename})),model:settings.textModel,endpoint:settings.baseUrl});
  const cached=get(p.id).planningSteps?.[key];
  if(cached?.fingerprint===deps&&cached.result&&management.store.get('pointReservations',cached.reservationId)?.status==='consumed')return cached.result;
  if(res.destroyed)fail(499,'连接中断，请重新提交。');
  const feature=['analyze','visual'].includes(key)?'text_help':'text_plan';
  const r=management.reserve(req.actor.id,feature,`${p.id}:${key}:${randomUUID()}`,{model:settings.textModel,resolution:'text'});
  const ctx=context.getStore();ctx.textReservations??=[];ctx.textReservations.push(r.id);
  try{
   const out=parse(await management.costs.run({userId:req.actor.id,feature,model:settings.textModel,resolution:'text',reference:r.id},()=>rawTextPlan(settings,prompt,assets)));
   if(res.destroyed||management.store.get('pointReservations',r.id)?.status!=='reserved')fail(499,'连接中断，本步骤未结算。');
   const latest=get(p.id);
   store.put('projects',{...latest,planningSteps:{...latest.planningSteps,[key]:{fingerprint:deps,reservationId:r.id,result:out,persistedAt:now()}}});
   management.settle(r.id,true);return out;
  }catch(e){management.settle(r.id,false);throw e;}
 }
 async function handle(req,res,path){
  if(!path.startsWith('/api/sets-lab/'))return false;
  if(path==='/api/sets-lab/projects'&&req.method==='POST'){json(res,201,store.put('projects',normalize(await body(req))));return true;}
  const m=path.match(/^\/api\/sets-lab\/projects\/([^/]+)(?:\/(analyze|visual|plan|generate|confirm-image))?$/);if(!m)fail(404,'实验版接口不存在。');
  let p=get(m[1]);const action=m[2];
  if(req.method==='GET'&&!action){json(res,200,p);return true;}
  if(req.method==='PUT'&&!action){const b=await body(req);if(b.updatedAt!==p.updatedAt)fail(409,'资料已更新，请重新载入。');json(res,200,store.put('projects',normalize(b,p)));return true;}
  if(req.method!=='POST')fail(405,'不支持该操作。');
  const b=await body(req);
  if(action==='confirm-image'){
   const j=find('jobs',b.jobId),card=p.cards.find(c=>c.id===j.cardId),latest=store.list('jobs').filter(x=>x.projectId===p.id&&x.cardId===j.cardId&&!x.textEdit).at(-1);
   if(j.projectId!==p.id||j.status!=='succeeded'||latest?.id!==j.id||!card||card.outputKind!=='main')fail(400,'只能确认当前成功的主图。');
   p=store.put('projects',{...p,cards:p.cards.map(c=>c.id===card.id?{...c,imageConfirmed:true,imageConfirmedAt:now(),confirmedJobId:j.id}:c),updatedAt:now()});json(res,200,p);return true;
  }
  if(action==='generate'){
   if(p.planningStatus!=='ready')fail(409,'请先完成策划。');
   const cards=p.cards.filter(c=>c.selected&&(!b.cardIds||b.cardIds.includes(c.id)));if(!cards.length)fail(400,'请选择任务。');
   const jobs=store.list('jobs');labGate(p,cards,jobs);
   if(jobs.some(j=>j.projectId===p.id&&cards.some(c=>c.id===j.cardId)&&['queued','running'].includes(j.status)))fail(409,'任务正在生成。');
   if(p.mode==='live')requireLive(cfg());if(!productAssetIds(p).length)fail(400,'请添加商品图。');
   const queued=snapshotBatch(p,cards,cfg());queued.jobs.forEach(j=>{j.prompt=labExecution(p,j.task);j.assetIds=productAssetIds(p).filter(k=>j.assetIds.includes(k));});
   store.transaction(()=>{management.requireImageBalance(queued.jobs);store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...p,cards:p.cards.map(c=>cards.some(x=>x.id===c.id)&&c.outputKind==='main'?{...c,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''}:c),updatedAt:now()});});
   json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return true;
  }
  if(!['analyze','visual','plan'].includes(action))fail(404,'操作不存在。');
  if(p.planningStatus==='running')fail(409,'策划正在执行。');
  const assets=p.assetIds.map(k=>find('assets',k)),safe={...p,brief:JSON.stringify(labFacts(p))};
  try{
   store.put('projects',{...p,planningStatus:'running',planningError:'',updatedAt:now()});
   if(action==='analyze'){
    const result=await step(req,res,p,action,productBriefPrompt(safe),assets,out=>{out={...out,audience:'建议：'+cut(out.audience).replace(/^建议[：:]\s*/,''),scenarios:'建议：'+cut(out.scenarios).replace(/^建议[：:]\s*/,''),specs:out.specs||'未提供'};return formatProductBrief(out,p.material,p.temperatureRange,p,{legacy:true});});
    p=store.put('projects',{...get(p.id),...result,planningStatus:'draft',analysisSource:'ai',updatedAt:now()});
   }else if(action==='visual'){
    const styleDirections=await step(req,res,p,action,visualStylePrompt(safe),assets,formatStyleDirections);
    p=store.put('projects',{...get(p.id),styleDirections,planningStatus:'draft',updatedAt:now()});
   }else{
    const preset=presetPlan(safe,config),roles=preset.cards.map(c=>({typeId:c.typeId,title:c.title,outputKind:c.outputKind,goal:c.description}));
    let result={globalVisualDirection:p.style,cards:preset.cards.map(c=>({description:c.description,lockedCopy:{headline:'',sellingLine:'',paramText:''}}))};
    if(p.executionMode!=='quick'){
     const webResearch=p.researchEnabled!==false?await research({...safe,kind:'sets'},{textCall:(_cfg,prompt,refs)=>step(req,res,p,'research',prompt,refs,out=>out)}):null;
     if(webResearch)store.put('projects',{...get(p.id),webResearch});
     const input={facts:labFacts(p),suggestions:p.brief,style:p.style,selectedStyle:p.styleDirections?.find(d=>d.id===p.selectedStyleDirectionId),specialRequirements:p.specialRequirements,market:p.market,platform:p.platform,language:p.language,roles,research:webResearch};
     const strategy=await step(req,res,p,'strategy',`为电商套图梳理购买旅程、单图分工和素材清单。facts 是唯一确认事实，suggestions、research 仅建议，禁止将其作为商品参数或承诺。缺失资料标待确认。遵循选中视觉系统和特殊要求。返回JSON {"journey":"...","materials":"...","direction":"..."}。输入：${JSON.stringify(input)}`,assets,out=>{if(!out||typeof out.direction!=='string')fail(502,'策划方向不完整。');return out;});
     result=await step(req,res,p,'cards',`按顺序输出与 roles 完全同数的逐图策划，一图一个主题。仅facts可用作商品事实，未知参数不填，删除无依据数据。遵循选中视觉系统。每图lockedCopy必须包含headline、sellingLine、paramText字符串，逐字锁定待用户确认。white类型或无文案语言全部为空。参数图有尺寸时必须包含“尺寸为手工测量，以实物为准”。返回JSON {"globalVisualDirection":"...","cards":[{"description":"主题与构图","lockedCopy":{"headline":"","sellingLine":"","paramText":""}}]}。输入：${JSON.stringify({input,strategy})}`,assets,out=>{if(!Array.isArray(out?.cards)||out.cards.length!==roles.length)fail(502,'策划任务数量与选择不一致。');out.cards.forEach((c,i)=>{if(typeof c.description!=='string')fail(502,'缺少构图说明。');labCopy({...c,typeId:roles[i].typeId},p);});return out;});
    }
    p=store.put('projects',{...get(p.id),globalVisualDirection:cut(result.globalVisualDirection),cards:preset.cards.map((c,i)=>({...c,description:cut(result.cards[i].description),lockedCopy:result.cards[i].lockedCopy,copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''})),planningStatus:'ready',updatedAt:now()});
   }
   json(res,200,p);
  }catch(e){store.put('projects',{...get(p.id),planningStatus:'failed',planningError:e.message,updatedAt:now()});throw e;}
  return true;
 }
 return {handle,normalize};
}
