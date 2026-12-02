import {savedDirectionSelection,directionPlanningInput,directionPlanningRules} from '../public/visual-directions.js';
import {generateVisualDirections} from './visual-directions.mjs';
import {analysisInputKey} from './analysis-input.mjs';
import {labOutputFields,labOutputKey,requireLabOutputs,labPlanSkeleton,assignSmartCards} from './sets-lab-planning.mjs';
import {outputTypes} from './gallery.mjs';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {galleryFields,normalizeTask,productAssetIds,presetPlan,snapshotBatch,reconcileRemovedReferences} from './gallery.mjs';
import {productBriefPrompt,formatProductBrief} from './product-brief.mjs';
import {estimateGeneration} from './generation-estimate.mjs';
import {labFacts,labCopy,measurementLiterals,unsupportedNumber,changedFactsUsed,strategyResearch} from './sets-lab-authority.mjs';
import {compileImageExecution} from './image-execution.mjs';
import {assessLabDimensions} from './sets-lab-dimensions.mjs';
export {labFacts,labCopy} from './sets-lab-authority.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const now=()=>new Date().toISOString();
const cut=(v,n=12000)=>String(v??'').slice(0,n);
export const fingerprint=value=>createHash('sha256').update(JSON.stringify(value??null)).digest('hex');
const analysisInputs=p=>fingerprint([analysisInputKey(p),labFacts(p)]);
function measurementCopy(c,p){
 const copy=c.lockedCopy;
 if(copy&&typeof copy.paramText==='string'&&c.typeId==='specs'&&p.language!=='无文案'&&!copy.paramText.includes('尺寸为手工测量，以实物为准'))return {...copy,paramText:[copy.paramText,'尺寸为手工测量，以实物为准'].filter(Boolean).join('\n')};
 return copy;
}
export function labGate(p,cards,jobs){
 if(cards.some(c=>c.outputKind==='detail')){
  const mains=p.cards.filter(c=>c.selected&&c.outputKind==='main');
  if(!mains.length)fail(409,'请先选择并确认主图，再生成详情图。');
  for(const c of mains){const current=jobs.filter(j=>j.projectId===p.id&&j.cardId===c.id&&!j.textEdit),j=current[0];if(!c.imageConfirmed||!c.copyLocked||!j||current.filter(x=>x.batchId===j.batchId).some(x=>x.status!=='succeeded')||c.confirmedJobId!==j.id||labExecution(p,c)!==j.prompt)fail(409,'请先生成并确认所有已选主图，再生成详情图。');}
 }
 cards.forEach(c=>labExecution(p,c));
}
export function labExecution(p,c){return compileImageExecution(p,c).prompt;}
export function createSetsLab({store,config,cfg,management,context,rawTextPlan,find,body,json,work,requireLive,research}){
 const get=id=>{const p=find('projects',id);if(p.kind!=='setsLab')fail(400,'该企划不属于策略实验版。');return p;};
 function normalize(b,old={}){
  if(old.kind&&old.kind!=='setsLab'||b.kind&&b.kind!=='setsLab')fail(400,'不能跨模块修改企划类型。');
  if(old.planningStatus==='running')fail(409,'策划进行中，请等待完成后再修改。');
  const assetIds=[...new Set(b.assetIds??old.assetIds??[])];if(assetIds.length>6)fail(400,'最多添加 6 张素材。');assetIds.forEach(k=>{if(find('assets',k).deleted)fail(400,'素材已删除。');});
  const p={...old,...Object.fromEntries(['name','product','brief','style','material','temperatureRange','setsConfirmation','specialRequirements','selectedStyleDirectionId','globalVisualDirection','market','platform','language','ratio','mode'].map(k=>[k,cut(b[k]??old[k]??'',k==='temperatureRange'?120:12000)])),id:old.id||randomUUID(),kind:'setsLab',assetIds,quality:'high',createdAt:old.createdAt||now(),updatedAt:now()};
  p.market=config.markets[p.market]?p.market:'中国大陆';p.platform=config.markets[p.market].includes(p.platform)?p.platform:config.markets[p.market][0];p.language=config.languages.includes(p.language)?p.language:config.languages[0];p.ratio=config.ratios.includes(p.ratio)?p.ratio:'1:1';p.mode=p.mode==='live'?'live':'demo';
  Object.assign(p,savedDirectionSelection(b,old));
  const outputs=labOutputFields(b,old);
  Object.assign(p,galleryFields({...old,...b,...outputs,kind:'setsLab',assetIds},old,config));
  // Shared gallery normalization defaults templates; lab intentionally has no default template.
  p.categoryTemplate=outputs.categoryTemplate;p.nonFreeCounts=outputs.nonFreeCounts;
  p.outputNeedsReplan=old.outputNeedsReplan===true||!!(old.id&&old.cards?.length&&labOutputKey(p)!==labOutputKey(old));
  const sourceCards=reconcileRemovedReferences({...p,cards:b.cards??old.cards??[]},old).cards.map(c=>c.referenceAssetIds?.some(k=>p.assetPurposes[k]==='spec')?{...c,referenceAssetIds:c.referenceAssetIds.filter(k=>p.assetPurposes[k]!=='spec'),referenceNeedsReview:true}:c);
  p.cards=sourceCards.slice(0,25).map((c,i)=>{const previous=old.cards?.find(x=>x.id===c.id),task=normalizeTask(c,i,p,config);const same=previous&&fingerprint({...task,selected:true})===fingerprint({...normalizeTask(previous,i,old,config),selected:true})&&fingerprint(c.lockedCopy)===fingerprint(previous.lockedCopy);return {...task,lockedCopy:c.lockedCopy?Object.fromEntries(['headline','sellingLine','paramText'].filter(k=>typeof c.lockedCopy[k]==='string').map(k=>[k,cut(c.lockedCopy[k],2000)])):undefined,copyLocked:c.copyLocked===true,imageConfirmed:same&&previous.imageConfirmed===true,imageConfirmedAt:same?previous.imageConfirmedAt||'':'',confirmedJobId:same?previous.confirmedJobId||'':'',copyNeedsRefresh:previous?.copyNeedsRefresh===true,confirmationRevision:previous?.confirmationRevision||0};});
  p.cards=p.cards.map(c=>({...c,lockedCopy:measurementCopy(c,p)}));
  if(new Set(p.cards.map(c=>c.id)).size!==p.cards.length)fail(400,'卡片标识重复。');
  const confirmationChanged=old.id&&fingerprint(labFacts(p))!==fingerprint(labFacts(old));
  const otherChanged=old.id&&fingerprint([p.assetIds,p.assetPurposes,p.style,p.globalVisualDirection,p.market,p.platform,p.language,p.mainRatio,p.detailRatio,p.resolution])!==fingerprint([old.assetIds,old.assetPurposes,old.style,old.globalVisualDirection,old.market,old.platform,old.language,old.mainRatio,old.detailRatio,old.resolution]);
  p.cards=p.cards.map(c=>{
   const prior=old.cards?.find(x=>x.id===c.id);
   const confirmedTask=prior?.confirmedJobId&&store.get('jobs',prior.confirmedJobId)?.task;
   if(otherChanged||confirmationChanged&&prior&&(changedFactsUsed(old,p,prior)||confirmedTask&&changedFactsUsed(old,p,confirmedTask)))return {...c,copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:'',copyNeedsRefresh:true,confirmationRevision:(prior?.confirmationRevision||0)+1};
   if(c.copyNeedsRefresh)return {...c,copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''};
   if(c.copyLocked)labCopy(c,p);
   return c;
  });
  const plannerChanged=old.id&&fingerprint([labFacts(p),p.brief,p.style,p.selectedStyleDirectionId,p.selectedStyleDirection?.needsReview,p.styleDirections,p.product,p.specialRequirements,p.market,p.platform,p.language,p.assetIds,p.assetPurposes,p.freeTypes,p.executionMode,p.mainRatio,p.detailRatio,p.researchEnabled,p.researchLinks,p.planningMode,p.mainCount,p.detailCount,p.categoryTemplate,p.globalImageModel,p.resolution,p.mode])!==fingerprint([labFacts(old),old.brief,old.style,old.selectedStyleDirectionId,old.selectedStyleDirection?.needsReview,old.styleDirections,old.product,old.specialRequirements,old.market,old.platform,old.language,old.assetIds,old.assetPurposes,old.freeTypes,old.executionMode,old.mainRatio,old.detailRatio,old.researchEnabled,old.researchLinks,old.planningMode,old.mainCount,old.detailCount,old.categoryTemplate,old.globalImageModel,old.resolution,old.mode]);
  if(plannerChanged){p.planningSteps={...p.planningSteps};delete p.planningSteps.strategy;delete p.planningSteps.cards;}
  return p;
 }
 async function step(req,res,p,key,prompt,assets,parse){
  const settings=cfg(),inputs=await Promise.all(assets.map(async a=>({id:a.id,hash:a.contentHash||(a.diskPath?createHash('sha256').update(await readFile(a.diskPath)).digest('hex'):a.filename)}))),deps=fingerprint({prompt,assets:inputs,model:settings.textModel,modelId:settings.textModelId,endpoint:settings.baseUrl,maxOutputTokens:settings.textOutputTokens,reasoningEffort:settings.reasoningEffort});
  const cached=get(p.id).planningSteps?.[key];
  if(cached?.status!=='failed'&&cached?.fingerprint===deps&&cached.result&&management.store.get('pointReservations',cached.reservationId)?.status==='consumed')return cached.result;
  const feature=['analyze','visual'].includes(key)?'text_help':'text_plan';
  const r=management.reserve(req.actor.id,feature,`${p.id}:${key}:${randomUUID()}`,{model:settings.textModel,resolution:'text'});
  const ctx=context.getStore();ctx.textReservations??=[];ctx.textReservations.push(r.id);ctx.durableTextReservations??=new Set();ctx.durableTextReservations.add(r.id);
  try{
   const out=parse(await management.costs.run({userId:req.actor.id,feature,tool:settings.apiTool,projectId:p.id,module:'setsLab',model:settings.textModel,resolution:'text',reference:r.id},()=>rawTextPlan(settings,prompt,assets)));
   if(management.store.get('pointReservations',r.id)?.status!=='reserved')fail(499,'连接中断，本步骤未结算。');
   const latest=get(p.id);
   store.transaction(()=>{store.put('projects',{...latest,planningSteps:{...latest.planningSteps,[key]:{fingerprint:deps,reservationId:r.id,result:out,persistedAt:now()}}});
   management.settle(r.id,true);});return out;
  }catch(e){management.recordFailure?.(r.id,e);management.settle(r.id,false);if(key==='strategy'&&e.strategyRejection){const latest=get(p.id),serialized=JSON.stringify(e.strategyRejection.result),limit=262144;store.put('projects',{...latest,strategyFailures:[...(latest.strategyFailures||[]),{status:'failed',step:'strategy',recordedAt:now(),reservationId:r.id,issue:e.strategyRejection.issue,confirmedInputs:labFacts(p),resultFormat:'json-text',resultJson:serialized.slice(0,limit),truncated:serialized.length>limit,originalChars:serialized.length}]});}throw e;}
 }
 async function handle(req,res,path){
  if(!path.startsWith('/api/sets-lab/'))return false;
  if(path==='/api/sets-lab/projects'&&req.method==='POST'){json(res,201,store.put('projects',normalize(await body(req))));return true;}
  const m=path.match(/^\/api\/sets-lab\/projects\/([^/]+)(?:\/(analyze|visual|plan|generate|estimate|confirm-image|refresh-copy|compile))?$/);if(!m)fail(404,'实验版接口不存在。');
  let p=get(m[1]);const action=m[2];
  if(req.method==='GET'&&!action){json(res,200,p);return true;}
  if(req.method==='PUT'&&!action){const b=await body(req);p=get(p.id);if(b.updatedAt!==p.updatedAt)fail(409,'资料已更新，请重新载入。');json(res,200,store.put('projects',normalize(b,p)));return true;}
  if(req.method!=='POST')fail(405,'不支持该操作。');
  const b=await body(req);
  if(action==='compile'){
   const c=p.cards.find(c=>c.id===b.cardId);if(!c)fail(404,'卡片不存在。');
   labGate(p,[c],store.list('jobs'));json(res,200,compileImageExecution(p,c));return true;
  }
  if(action==='refresh-copy'){
   const c=p.cards.find(c=>c.id===b.cardId);if(!c)fail(404,'卡片不存在。');
   const next={...c,description:cut(b.description??c.description),lockedCopy:b.lockedCopy,copyNeedsRefresh:false,copyLocked:true};
   labExecution(p,next);
   p=store.put('projects',{...p,cards:p.cards.map(x=>x.id===c.id?{...next,copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''}:x),updatedAt:now()});json(res,200,p);return true;
  }
  if(action==='estimate'){
   const selected={...p,kind:'sets',cards:p.cards.filter(c=>c.selected&&(!b.cardIds||b.cardIds.includes(c.id)))};
   json(res,200,estimateGeneration(selected,cfg(),management.quote,management.imageDetails,store.list('jobs'),store.list('batches'),store.list('pointReservations')));return true;
  }
  if(action==='confirm-image'){
   const j=find('jobs',b.jobId),card=p.cards.find(c=>c.id===j.cardId),latest=store.list('jobs').find(x=>x.projectId===p.id&&x.cardId===j.cardId&&!x.textEdit);
   if(j.projectId!==p.id||j.status!=='succeeded'||latest?.id!==j.id||!card||card.outputKind!=='main')fail(400,'只能确认当前成功的主图。');
   if(!card.copyLocked||labExecution(p,card)!==j.prompt)fail(409,'主图方案或文案已变更，请按当前方案重新生成。');
   // Re-read the saved bytes, including older jobs, without backfilling history.
   const asset=find('assets',j.resultId);
   let dimensionCheck;
   try{dimensionCheck=assessLabDimensions(await readFile(asset.diskPath),j,card);}catch{}
   if(dimensionCheck?.status!=='passed')fail(409,'图片实际像素未通过当前卡片尺寸检查，不能确认主图。');
   if(store.list('jobs').some(x=>x.batchId===j.batchId&&x.cardId===j.cardId&&x.status!=='succeeded'))fail(409,'该主图仍有未完成或失败结果，请先完成重试。');
   p=store.put('projects',{...p,cards:p.cards.map(c=>c.id===card.id?{...c,imageConfirmed:true,imageConfirmedAt:now(),confirmedJobId:j.id}:c),updatedAt:now()});json(res,200,p);return true;
  }
  if(action==='generate'){
   if(p.outputNeedsReplan)fail(409,'出图设置已变更，请先重新策划。');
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
  if(action==='plan')requireLabOutputs(p);
  if(action==='visual'){
   const latest=get(p.id);
   if(latest.planningStatus==='running')fail(409,'策划正在执行。');
   const refs=productAssetIds(latest).map(k=>find('assets',k));
   const saved=await generateVisualDirections({project:latest,userId:req.actor.id,settings:cfg(),assets:refs,store,management,requestModel:rawTextPlan});
   json(res,200,saved);return true;
  }
  const assets=p.assetIds.map(k=>find('assets',k)),safe={...p,brief:JSON.stringify(labFacts(p))};
  try{
   store.put('projects',{...p,planningStatus:'running',planningError:'',updatedAt:now()});
   if(action==='analyze'){
    const result=await step(req,res,p,action,productBriefPrompt(safe)+'\n策略实验版补充：参数图读数仅为待用户核对并保存的候选，不是确认事实。只有facts中用户已保存的确认栏、材质和温度可作事实；specs只整理清晰读数供预填，不得把未保存读数用于卖点或称为已确认；不可读、冲突、推测和推荐值不得填入specs，问题单独写reviewNotes，不可读参数写未提供。人群和场景以建议：开头。另返回 temperatureRecommendations 数组，包含该类商品常见的 3–5 个温度范围候选，每项为 {name:范围字符串,reason:简短依据}；无法合理推荐时返回空数组。这些是市场常见候选，不是本商品耐温结论，不得写入 specs 或 sellingPoints，不得据此声称耐高温或骤冷骤热。材质和温度范围均为选填，缺失时仍可策划，不猜测补齐。',assets,out=>{out={...out,audience:'建议：'+cut(out.audience).replace(/^建议[：:]\s*/,''),scenarios:'建议：'+cut(out.scenarios).replace(/^建议[：:]\s*/,''),specs:out.specs||'未提供'};const temperatureRecommendations=Array.isArray(out.temperatureRecommendations)?[...new Map(out.temperatureRecommendations.filter(v=>v&&typeof v.name==='string'&&v.name.trim()).map(v=>[v.name.trim().slice(0,120),{name:v.name.trim().slice(0,120),reason:typeof v.reason==='string'?v.reason.trim().slice(0,300):''}])).values()].slice(0,5):[];return {...formatProductBrief(out,p.material,p.temperatureRange,p,{legacy:true}),temperatureRecommendations};});
    const latest={...get(p.id),planningStatus:'draft'};
    if(analysisInputs(latest)!==analysisInputs(p))fail(409,'识图期间商品资料已修改，原资料已保留，请重新识图。');
    const analysis={...result,product:latest.product||result.product};
    p=store.put('projects',{...normalize({...latest,...analysis},latest),...analysis,setsConfirmation:latest.setsConfirmation,planningStatus:'draft',analysisSource:'ai',updatedAt:now()});
   }else{
    let preset=labPlanSkeleton(safe,config);const roles=preset.cards.map(c=>({typeId:c.typeId,title:c.title,outputKind:c.outputKind,goal:c.description}));
    let result={globalVisualDirection:preset.globalVisualDirection,cards:preset.cards.map(c=>({description:c.description,lockedCopy:{headline:'',sellingLine:'',paramText:''}}))};
    if(p.executionMode!=='quick'){
     const webResearch=p.researchEnabled!==false?await research({...safe,kind:'sets'},{textCall:(_cfg,prompt,refs)=>step(req,res,p,'research',prompt,refs,out=>out)}):null;
     if(webResearch)store.put('projects',{...get(p.id),webResearch});
     const input={planningMode:p.planningMode,mainCount:p.mainCount,detailCount:p.detailCount,...(p.planningMode==='smart'?{availableTypes:outputTypes.map(({id,name,goal,outputKind})=>({typeId:id,name,goal,outputKind}))}:{}),facts:labFacts(p),suggestions:p.brief,...directionPlanningInput(p),specialRequirements:p.specialRequirements,multiSku:p.multiSku,skus:p.skus,categoryTemplate:p.categoryTemplate,executionMode:p.executionMode,market:p.market,platform:p.platform,language:p.language,roles,outputs:preset.cards.map(c=>({ratio:c.imgRatio,size:c.size})),assetManifest:p.assetIds.map((id,i)=>({imageNumber:i+1,id,purpose:p.assetPurposes?.[id]||'product'})),research:strategyResearch(webResearch)};
     const strategy=await step(req,res,p,'strategy',`为电商套图梳理购买旅程、单图分工和素材清单。facts 是唯一确认事实，suggestions、research 仅建议，禁止将其作为商品参数或承诺。只有用户核对并保存进facts的确认栏、材质、温度可作确认事实；简报、参考图或研究中未进入facts的数值不可升格为事实，不得写入文案或构图指令。缺失资料标待确认。遵循选中视觉系统和特殊要求。${directionPlanningRules}返回JSON {"journey":"...","materials":"...","direction":"..."}。输入：${JSON.stringify(input)}`,assets,out=>{if(!out||typeof out.direction!=='string')fail(502,'策划方向不完整。');return out;});
     const smartInstructions=p.planningMode==='smart'?'智能组图：roles仅是角色与尺寸槽位，不是已选类型。根据商品资料、确认事实、视觉方向选择availableTypes中与商品相符的类型，主图槽只选main类型，详情槽只选detail类型；不得因目录含服装配饰而给非服装商品安排试穿试戴。同类型可重复，但每张沟通方向须互补，不重复同一卖点。每张cards额外返回typeId与outputKind；主图必须'+p.mainCount+'张，详情必须'+p.detailCount+'张。':'';
     result=await step(req,res,p,'cards',smartInstructions+`按顺序输出与 roles 完全同数的逐图策划，一图一个主题。仅facts可用作商品事实，所有数值必须逐字来自facts。简报与参数图读数未确认时不得称已确认参数，不进入description或lockedCopy。未知参数不填，删除无依据数据。遵循选中视觉系统。${directionPlanningRules}每图lockedCopy必须包含headline、sellingLine、paramText字符串，逐字锁定待用户确认。white类型或无文案语言全部为空。参数图有尺寸时必须包含“尺寸为手工测量，以实物为准”。返回JSON {"globalVisualDirection":"...","cards":[{${p.planningMode==='smart'?'"typeId":"availableTypes中的typeId","outputKind":"main或detail",':''}"description":"主题与构图","lockedCopy":{"headline":"","sellingLine":"","paramText":""}}]}。输入：${JSON.stringify({input,strategy})}`,assets,out=>{if(p.planningMode==='smart')assignSmartCards(out,p,config);else if(!Array.isArray(out?.cards)||out.cards.length!==roles.length)fail(502,'策划任务数量与选择不一致。');out.cards.forEach((c,i)=>{if(typeof c.description!=='string')fail(502,'缺少构图说明。');if(unsupportedNumber(measurementLiterals(c.description).join(' '),p))fail(502,'构图说明含未确认参数，请核对确认资料后重新策划。');labCopy({...c,typeId:p.planningMode==='smart'?c.typeId:roles[i].typeId},p);});return out;});
    }
    if(p.planningMode==='smart')preset.cards=assignSmartCards(result,p,config);
    p=store.put('projects',{...get(p.id),outputNeedsReplan:false,globalVisualDirection:cut(result.globalVisualDirection),cards:preset.cards.map((c,i)=>({...c,taskSource:p.executionMode==='quick'?'quick':'ai',description:cut(result.cards[i].description),lockedCopy:measurementCopy({...c,lockedCopy:result.cards[i].lockedCopy},p),copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''})),planningStatus:'ready',updatedAt:now()});
   }
   json(res,200,p);
  }catch(e){store.put('projects',{...get(p.id),planningStatus:'failed',planningError:e.message,updatedAt:now()});throw e;}
  return true;
 }
 return {handle,normalize};
}
