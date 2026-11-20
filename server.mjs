import {testModelGeneration} from './lib/model-generation-test.mjs';
import {whitebgFields,whitebgBatch} from './lib/whitebg.mjs';
import {retouchFields,retouchBatch} from './lib/retouch.mjs';
import {editingFields,editingBatch} from './lib/aiediting.mjs';
import {createSetsLab,labGate,labExecution} from './lib/sets-lab.mjs';
import {assessLabDimensions} from './lib/sets-lab-dimensions.mjs';
import {analysisInputKey} from './lib/analysis-input.mjs';
import {anyeditFields,anyeditBatch,anyeditModelCapabilities} from './lib/anyedit.mjs';
import {smartFields,smartBatch,smartPlanPrompt,normalizeSmartPlan} from './lib/smart.mjs';
import {skuFields,requireSkuCoverage,skuRecommendationPrompt,applySkuRecommendation,skuRewritePrompt,applySkuRewrite} from './lib/sku.mjs';
import {replicaFields,replicaBatch} from './lib/replica.mjs';
import {talentConfig,talentPrompt,talentOptions} from './lib/talent.mjs';
import {clothingFields,clothingPlan,clothingPrompt,clothingSignature,validateClothingGeneration} from './lib/clothing.mjs';
import {aplusModules} from './lib/aplus.mjs';
import {textEditBatch} from './lib/image-text-edit.mjs';
import {directions,outputTypes,categoryTemplates,galleryFields,normalizeTask,productAssetIds,galleryPrompt,structuredPlan,presetPlan,snapshotBatch,batchSummary,reconcileRemovedReferences} from './lib/gallery.mjs';
import {explorationHistory,explorationSeed,explorationReviewPrompt,applyExplorationReview} from './lib/exploration.mjs';
import {marketingReviewPrompt,applyMarketingReview,isMarketingTask} from './lib/marketing-review.mjs';
import {searchVisualReferences} from './lib/web-research.mjs';
import {commerceAnalysisPrompt,normalizeCommerceAnalysis} from './lib/commerce-references.mjs';
import {visualReviewPrompt,normalizeVisualReview,productReferenceJob} from './lib/visual-review.mjs';
import http from 'node:http';
import {createGenerationTiming} from './lib/generation-timing.mjs';
import {createImageQueue,imageConcurrency} from './lib/image-queue.mjs';
import { createAuth } from './lib/auth.mjs';
import {guardAdminRequest} from './lib/admin-permissions.mjs';
import {ADMIN_ENTRY} from './config/admin-entry.mjs';
import { estimatePlan } from './lib/plan-estimate.mjs';
import {estimateGeneration} from './lib/generation-estimate.mjs';
import {ownedStore,migrateOwnership} from './lib/ownership.mjs';
import {createOperations} from './lib/operations.mjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createManagement } from './lib/management.mjs';
import {modelEntries,selectModel,saveModel,safeModels} from './lib/provider-models.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID,createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { openStore } from './lib/store.mjs';
import { deleteTask } from './lib/task-delete.mjs';
import { settings, publicSettings, requireLive, textPlan as rawTextPlan, smartTextPlan as rawSmartTextPlan, polishReplicaPrompt as rawPolishReplicaPrompt, draftReplicaPrompt as rawDraftReplicaPrompt, generateImage, generateTalent, sampleSvg, demoImage } from './lib/provider.mjs';
import { zip } from './lib/zip.mjs';
import { productBriefPrompt, formatProductBrief, analyzedProductName, visualStylePrompt, formatStyleDirections, syncMaterialBrief, normalizeMaterial, syncTemperatureBrief } from './lib/product-brief.mjs';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const DATA=process.env.STUDIO_DATA_DIR?path.resolve(process.env.STUDIO_DATA_DIR):path.join(ROOT,'data');
await mkdir(path.join(DATA,'files'),{recursive:true});
const requestContext=new AsyncLocalStorage();
const management=createManagement(openStore(DATA),requestContext,()=>{const c=cfg(),images=c.modelEntries?c.modelEntries.filter(m=>m.type==='image'&&m.enabled).map(m=>m.model):[...new Set([...(config.imageModels||[]),c.imageModel,...store.list('jobs').map(j=>j.model)].filter(Boolean))],texts=c.modelEntries?c.modelEntries.filter(m=>m.type==='text'&&m.enabled).map(m=>m.model):[c.textModel].filter(Boolean);return {sizes:config.sizes,imageModel:c.imageModel,imageModels:images,textModels:texts,models:[...images,...texts],modelsManaged:!!c.modelEntries};});
const store=ownedStore(management.store,requestContext);
migrateOwnership(management.store);
const operations=createOperations(management.store,management);
// Cookies share a host across ports; keep separate local workspaces independent.
const auth=createAuth(store,{adminEntry:ADMIN_ENTRY,cookieName:'shelfie_session_'+createHash('sha256').update(DATA.toLowerCase()).digest('hex').slice(0,12),legacyCookieName:'shelfie_session',onImageConcurrencyChange:()=>void work()});
const textPlan=management.billText(rawTextPlan),smartTextPlan=management.billText(rawSmartTextPlan),polishReplicaPrompt=management.billText(rawPolishReplicaPrompt),draftReplicaPrompt=management.billText(rawDraftReplicaPrompt);
const config=JSON.parse(await readFile(path.join(ROOT,'config/tools.json'),'utf8'));
config.anyeditModelCapabilities=anyeditModelCapabilities;
config.aplusModules=aplusModules;config.directions=directions;config.outputTypes=outputTypes;config.categoryTemplates=categoryTemplates;
const now=()=>new Date().toISOString();
const id=()=>randomUUID();
const cfg=()=>settings(store.get('settings','provider')||{});
const availableConfig=()=>{const c=cfg();return c.modelEntries?{...config,imageModels:c.modelEntries.filter(m=>m.type==='image'&&m.enabled).map(m=>m.model)}:config;};
const fail=(s,message)=>{throw Object.assign(new Error(message),{status:s});};
const text=(v,max=12000)=>String(v??'').slice(0,max);
const find=(kind,k)=>store.get(kind,k)||fail(404,'记录不存在。');
const creativeBrief=p=>p.styleDirections?.length?p.brief.split(/\n\n6\. 视觉风格/)[0]:p.brief;
function assetView(a){const {diskPath,...v}=a;return {...v,url:`/files/${a.id}`};}
function sniff(b){if(b.length>=8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return ['image/png','.png'];if(b[0]===255&&b[1]===216&&b[2]===255)return ['image/jpeg','.jpg'];if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')return ['image/webp','.webp'];return null;}
async function addAsset(bytes,name,mime,ext,source='upload',userId){
  const k=id(),filename=k+ext,diskPath=path.join(DATA,'files',filename);
  await writeFile(diskPath,bytes,{flag:'wx'});
  return store.put('assets',{id:k,userId,name:text(name,150),filename,mime,diskPath,source,contentHash:createHash('sha256').update(bytes).digest('hex'),size:bytes.length,createdAt:now(),deleted:false});
}
for(const a of store.list('assets'))if(a.source==='upload'&&!a.deleted&&!a.contentHash){try{store.put('assets',{...a,contentHash:createHash('sha256').update(await readFile(a.diskPath)).digest('hex')});}catch(e){if(e.code!=='ENOENT')throw e;}}
let uploadQueue=Promise.resolve();
function uploadUniqueAsset(bytes,name,type){
  const pending=uploadQueue.catch(()=>{}).then(async()=>{
    const hash=createHash('sha256').update(bytes).digest('hex');
    const existing=store.list('assets').find(a=>a.source==='upload'&&!a.deleted&&a.contentHash===hash);
    return existing||await addAsset(bytes,name,...type);
  });uploadQueue=pending;return pending;
}
if(!store.get('assets','sample-product')){
  const diskPath=path.join(DATA,'files','sample-product.svg');await writeFile(diskPath,sampleSvg());
  store.put('assets',{id:'sample-product',name:'晨间随行杯 · 原创示例插画',filename:'sample-product.svg',mime:'image/svg+xml',diskPath,source:'sample',size:Buffer.byteLength(sampleSvg()),createdAt:now(),deleted:false});
}
// Never silently replay external requests after an interrupted process.
for(const j of store.list('jobs')) if(['running','queued'].includes(j.status))store.put('jobs',{...j,status:'failed',error:'服务已重启，任务执行中断。请检查结果后手动重试。',updatedAt:now()});
// Move the former generated sixth section out of the editable product brief.
for(const p of store.list('projects')){
  if(p.analysisSource==='ai'&&p.styleDirections?.length&&p.brief.includes('\n\n6. 视觉风格'))store.put('projects',{...p,briefBeforeVisualSplit:p.brief,brief:p.brief.split(/\n\n6\. 视觉风格/)[0],updatedAt:now()});
}
function validateDraft(b,previous={}){
 if(b.kind==='setsLab'||previous.kind==='setsLab')fail(400,'请使用策略实验版专用接口。');
 if(previous.kind&&b.kind&&previous.kind!==b.kind)fail(400,'不能跨模块更改企划类型。');
  if((b.kind||previous.kind)==='sets')b={...b,quality:'high'};
  const material=Object.hasOwn(b,'material')?normalizeMaterial(b.material):previous.material||'';
  const temperatureRange=String(Object.hasOwn(b,'temperatureRange')?b.temperatureRange??'':previous.temperatureRange||'').replace(/[\r\n\t]/g,' ').trim().slice(0,120);
  b={...b,brief:syncTemperatureBrief(syncMaterialBrief(text(b.brief),material,previous.material),temperatureRange,previous.temperatureRange)};
  previous={...previous,material,temperatureRange,...galleryFields(b,previous,config),...clothingFields(b,previous,k=>find('assets',k)),...replicaFields(b,previous,k=>store.get('assets',k)),...smartFields(b,previous,k=>store.get('assets',k)),...anyeditFields(b,previous,k=>store.get('assets',k)),...retouchFields(b,previous,k=>store.get('assets',k)),...whitebgFields(b,previous,k=>store.get('assets',k)),...editingFields(b,previous,k=>store.get('assets',k))};
  const market=config.markets[b.market]?b.market:'中国大陆';
  const platforms=config.markets[market];
  const assets=(b.kind||previous.kind)==='whitebg'?[...(previous.whitebg?.sourceIds||[])]: (b.kind||previous.kind)==='retouch'?[...(previous.retouch?.sourceIds||[])]:Array.isArray(b.assetIds)?[...new Set(b.assetIds)].slice(0,(b.kind||previous.kind)==='smart'?10:6):[];
  for(const k of assets){const a=find('assets',k);if(a.deleted)fail(400,'所选素材已归档。');}
  if(previous.materialRecommendationAssetIds&&JSON.stringify(assets)!==JSON.stringify(previous.materialRecommendationAssetIds))previous={...previous,materialRecommendations:[],materialRecommendationAssetIds:[]};
  const taskContext={...previous,...b,...skuFields(b,previous),assetPurposes:previous.assetPurposes,ratio:config.ratios.includes(b.ratio)?b.ratio:'1:1',quality:config.qualities.includes(b.quality)?b.quality:'auto'};
  b=reconcileRemovedReferences(b,previous);
  const cards=Array.isArray(b.cards)?b.cards.slice(0,25).map((c,i)=>normalizeTask(c,i,taskContext,config)):[];
  if(new Set(cards.map(c=>c.id)).size!==cards.length)fail(400,'方案卡片标识重复。');
  const requestedSelection=Object.hasOwn(b,'selectedStyleDirectionId')?b.selectedStyleDirectionId:previous.selectedStyleDirectionId;
  const selectedStyleDirectionId=requestedSelection==='custom'||previous.styleDirections?.some(d=>d.id===requestedSelection)?requestedSelection:null;
  previous={...previous,selectedStyleDirectionId,textMode:['auto','live','demo'].includes(b.textMode)?b.textMode:previous.textMode||'auto',analysisEdited:previous.analysisSource==='ai'&&(previous.analysisEdited||text(b.brief)!==previous.brief)};
  return {...previous,workspaceReset:previous.workspaceReset===true||b.workspaceReset===true,id:previous.id||id(),name:text(b.name,120)||'未命名商品企划',kind:['aiediting','whitebg','retouch','anyedit','smart','sets','clothing','aplus','replica','single','video'].includes(b.kind)?b.kind:'sets',assetIds:assets,product:text(b.product,120),brief:text(b.brief),style:text(b.style,1500),market,platform:platforms.includes(b.platform)?b.platform:platforms[0],language:config.languages.includes(b.language)?b.language:config.languages[0],ratio:config.ratios.includes(b.ratio)?b.ratio:'1:1',quality:config.qualities.includes(b.quality)?b.quality:'auto',count:Math.min(16,Math.max(1,Number(b.count)||6)),singleType:['白底主图','生活场景','核心卖点'].includes(b.singleType)?b.singleType:'白底主图',mode:b.kind==='replica'||b.mode==='live'?'live':'demo',cards,planSource:previous.planSource||'manual',createdAt:previous.createdAt||now(),updatedAt:now()};
}
const roles=['白底主图','品牌主视觉','核心卖点','材质与细节','生活场景','规格与信任','使用方式','品牌收官'];
const purposes=['清晰展示商品整体，主体居中，纯净白色背景，保留真实轮廓和颜色。','建立品牌视觉记忆，柔和侧光，主体与背景层次分明。','突出用户填写的一个核心卖点，不增加未经证实的功效。','展示参考图中可见的工艺细节，不编造内部结构。','营造自然使用场景，保持商品尺寸比例，不添加虚构配件。','只展示已提供的规格；未知尺寸、材质和认证标记待确认。','明确使用关系和操作步骤，避免改变商品结构。','呼应全套视觉，保留文字空间，克制表达商品价值。'];
function localPlan(p){
  const n=p.kind==='single'?1:p.count;
  return Array.from({length:n},(_,i)=>{
    const title=p.kind==='single'?p.singleType:p.kind==='video'?`分镜 ${i+1} · ${['开场吸引','商品亮相','细节展示','使用场景','核心价值','结束引导'][i%6]}`:roles[i%8];
    const description=p.kind==='video'?`第 ${i*3}–${(i+1)*3} 秒：${purposes[i%8]} 镜头平缓推进，字幕内容使用已确认的商品资料。`:purposes[p.kind==='single'?{'白底主图':0,'生活场景':4,'核心卖点':2}[p.singleType]:i%8];
    return {id:id(),index:i,title,description,selected:true,prompt:`商品：${p.product||'待确认商品'}。已提供资料：${p.brief||'资料待补充，不推断规格。'}\n用途：${title}。${description}\n视觉风格：${p.style}。平台：${p.platform}；市场：${p.market}；文案语言：${p.language}；比例：${p.ratio}。严格保持参考图的商品外形、颜色和标识；避免编造尺寸、认证、功效。`};
  });
}
const imageQueue=createImageQueue({
 list:()=>['jobs','talentJobs'].flatMap(kind=>store.list(kind).reverse().filter(j=>j.status==='queued').map(j=>({key:kind+':'+j.id,kind,userId:j.userId||null,job:j}))).sort((a,b)=>(a.job.updatedAt||a.job.createdAt).localeCompare(b.job.updatedAt||b.job.createdAt)),
 limit:userId=>imageConcurrency(store.get('users',userId)),
 run:entry=>requestContext.run({},()=>entry.kind==='talentJobs'?runTalentJob(entry.job):runImageJob(entry.job)),
 onError:(error,entry)=>{console.error('Image queue task failed:',entry.key,error.message);const j=store.get(entry.kind,entry.job.id);if(j&&['running','queued'].includes(j.status))store.put(entry.kind,{...j,status:'failed',error:'任务执行异常，请查看记录后重试。',updatedAt:now()});}
});
const work=()=>requestContext.run({},()=>imageQueue.wake());
async function runImageJob(j){
    store.put('jobs',{...j,status:'running',startedAt:now(),updatedAt:now()});
    const markTiming=createGenerationTiming(j.updatedAt||j.createdAt,timing=>store.put('jobs',{...find('jobs',j.id),timing}));
    try{
      const refs=j.assetIds.map(k=>find('assets',k));
      let result;
      if(j.mode==='demo'){
        await new Promise(r=>setTimeout(r,650));
        result=await addAsset(Buffer.from(await demoImage(j,refs[0])),`${j.title} · 演示排版`,'image/svg+xml','.svg','demo',j.userId);
      }else{
        const bytes=await management.costs.run({userId:j.userId,taskId:j.id,reference:j.billingReservationId,...management.imageDetails(j,store.get('projects',j.projectId))},()=>j.smart&&!refs.length?generateTalent(cfg(),j,markTiming):generateImage(cfg(),j,refs,markTiming)),type=sniff(bytes);if(!type)throw new Error('模型返回内容不是支持的 PNG、JPG 或 WebP 图片。');
        markTiming('saveStartedAt');
        result=await addAsset(bytes,j.title,...type,'ai',j.userId);
        const source=store.get('batches',j.batchId)?.snapshot||store.get('projects',j.projectId);
        if(source?.kind==='setsLab'){
          const dimensionCheck=assessLabDimensions(bytes,j);
          result=store.put('assets',{...result,dimensionCheck});
          store.put('jobs',{...find('jobs',j.id),dimensionCheck});
        }
        markTiming('savedAt');
      }
      markTiming('finishedAt');
      store.put('jobs',{...find('jobs',j.id),status:'succeeded',resultId:result.id,updatedAt:now(),completedAt:now()});
      const snapshot=store.get('batches',j.batchId)?.snapshot||store.get('projects',j.projectId);
      if(j.mode==='live'&&['sets','setsLab'].includes(snapshot?.kind)&&snapshot.visualReviewEnabled!==false){
        // Review failure must never turn a saved image into a failed generation.
        try{await reviewGeneratedImage(find('jobs',j.id),snapshot,{background:true});}catch{}
      }
    }catch(e){markTiming('failedAt');store.put('jobs',{...find('jobs',j.id),status:'failed',error:text(e.message,800),updatedAt:now()});}
}

async function runCommerceResearch(project,{force=false,textCall=textPlan}={}){
 const result=await searchVisualReferences(force?{...project,webResearch:null}:project);
 if(result.status!=='collected')return result;
 const sources=[],assets=[];await mkdir(path.join(DATA,'research'),{recursive:true});
 try{
  if(!publicSettings(cfg()).textReady)throw Error('需要支持图片输入的文本模型，才能分析电商商品案例');
  for(const source of result.sources){const {_imageBytes,...meta}=source;const ext=source.mime==='image/png'?'.png':source.mime==='image/webp'?'.webp':'.jpg',imageFile=id()+ext,diskPath=path.join(DATA,'research',imageFile);await writeFile(diskPath,_imageBytes,{flag:'wx'});sources.push({...meta,imageFile});assets.push({mime:source.mime,diskPath});}
  const analyzed=normalizeCommerceAnalysis(await textCall(cfg(),commerceAnalysisPrompt(project,sources),assets),sources);
  const relevant=analyzed.filter(s=>s.analysis.relevant);
  if(!relevant.length)return {...result,status:'failed',sources:analyzed,error:'已读取候选图片，但没有与当前商品匹配的案例，本轮不采用'};
  return {...result,status:'succeeded',sources:relevant,analyzedAt:now(),analysisModel:cfg().textModel};
 }catch(error){return {...result,status:'failed',sources,error:text(error.message,300)};}
}

async function reviewGeneratedImage(job,project,{background=false}={}){
 const current=store.get('jobs',job.id);
 if(!current||current.status!=='succeeded'||current.mode!=='live'||!current.resultId)fail(400,'请先完成真实图片生成。');
 if(current.visualReview?.status==='running')fail(409,'该图正在检查，请稍候。');
 const original=productReferenceJob(current,k=>store.get('jobs',k));
 project=store.get('batches',original.batchId)?.snapshot||project;
 const result=find('assets',current.resultId),refs=original.assetIds.map(k=>find('assets',k)).filter(a=>a.mime!=='image/svg+xml');
 if(!refs.length)fail(400,'没有可用于对照的商品原图。');
 const resultId=current.resultId,startedAt=now();let reservation;
 store.put('jobs',{...current,visualReview:{status:'running',startedAt,resultId}});
 try{
  let out;
  const invoke=()=>rawTextPlan(cfg(),visualReviewPrompt(project,current),[result,...refs.slice(0,5)]);
  if(background){
   if(current.userId)reservation=management.reserve(current.userId,'text_plan','visual-review:'+job.id+':'+id(),{model:cfg().textModel,resolution:'text'});
   out=await management.costs.run({userId:current.userId,taskId:current.id,feature:'text_plan',model:cfg().textModel,resolution:'text',reference:reservation?.id},invoke);
  }else out=await textPlan(cfg(),visualReviewPrompt(project,current),[result,...refs.slice(0,5)]);
  const report={...normalizeVisualReview(out),status:'succeeded',startedAt,completedAt:now(),resultId,model:cfg().textModel,referenceAssetIds:refs.slice(0,5).map(a=>a.id),omittedReferenceCount:Math.max(0,refs.length-5)};
  const latest=store.get('jobs',job.id);if(latest?.resultId===resultId)store.put('jobs',{...latest,visualReview:report});
  if(reservation)management.settle(reservation.id,true);
  return report;
 }catch(error){
  if(reservation)management.settle(reservation.id,false);
  const latest=store.get('jobs',job.id);if(latest?.resultId===resultId)store.put('jobs',{...latest,visualReview:{status:'failed',startedAt,completedAt:now(),resultId,error:text(error.message,500)}});
  throw error;
 }
}

for(const j of store.list('jobs'))if(j.visualReview?.status==='running')store.put('jobs',{...j,visualReview:{...j.visualReview,status:'failed',completedAt:now(),error:'服务重启中断了成图检查，图片已保留，可手动重试。'}});
for(const j of store.list('talentJobs'))if(['queued','running'].includes(j.status))store.put('talentJobs',{...j,status:'failed',error:'服务重启中断了模特生成，请先核对服务商记录，再决定是否重新生成。',updatedAt:now()});
const workTalents=work;
async function runTalentJob(j){
 store.put('talentJobs',{...j,status:'running',updatedAt:now()});
 try{const bytes=await management.costs.run({userId:j.userId,taskId:j.id,reference:j.billingReservationId,...management.imageDetails(j,store.get('projects',j.projectId))},()=>generateTalent(cfg(),j)),type=sniff(bytes);if(!type)throw Error('图片接口返回的模特不是有效的 PNG、JPG 或 WebP 图片。');
 const asset=await addAsset(bytes,j.name,...type,'ai-talent',j.userId);
 store.put('assets',{...asset,talentConfig:j.config});
 store.put('talentJobs',{...j,status:'succeeded',resultId:asset.id,updatedAt:now()});
 }catch(e){store.put('talentJobs',{...j,status:'failed',error:text(e.message,800),updatedAt:now()});}
}

function enqueue(project,b){
  if(['aiediting','replica','smart','whitebg','retouch','anyedit'].includes(project.kind))fail(400,'请使用当前模块的专用生成入口。');
  if(project.kind==='clothing')validateClothingGeneration(project);
  if(project.kind==='video')fail(400,'当前视频工作台仅支持分镜策划与导出。');
  if(project.mode==='live')requireLive(cfg());
  if(!productAssetIds(project).length)fail(400,'请至少上传一张商品图，参数图不能用于生成。');
  const cards=project.cards.filter(c=>c.selected&&(!b.cardIds||b.cardIds.includes(c.id))).map((c,i)=>normalizeTask(c,c.index??i,project,config));
  if(!b.cardIds)requireSkuCoverage(project,cards);
  const existing=store.list('jobs');if(existing.some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)&&cards.some(c=>c.id===j.cardId)))fail(409,'选中任务已有生成进行中，请等待完成。');
  const {batch,jobs}=snapshotBatch(project,cards,cfg());store.transaction(()=>{management.requireImageBalance(jobs);store.put('batches',batch);jobs.forEach(j=>store.put('jobs',j));});return {batchId:batch.id,jobs};
}
async function body(req){let len=0;const chunks=[];for await(const b of req){len+=b.length;if(len>16*1024*1024)fail(413,'请求过大，单张图片最多 10MB。');chunks.push(b);}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{fail(400,'请求数据格式错误。');}}
function json(res,status,value){if(res.auditRequest&&status<400)res.auditRequest.resultSummary={resourceId:value.user?.id||value.id||value.batchId,resourceName:value.user?.name||value.product||value.name};res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));}
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
for(const p of store.list('projects'))if(p.planningStatus==='running')store.put('projects',{...p,planningStatus:'failed',planningError:'服务重启中断了策划，请手动重新策划。'});
const setsLab=createSetsLab({store,config,cfg,management,context:requestContext,rawTextPlan,find,body,json,work,requireLive,research:runCommerceResearch});
const server=http.createServer((req,res)=>requestContext.run({req},async()=>{
 let planningProjectId=null;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try{
    const expected=new Set([`127.0.0.1:${server.address().port}`,`localhost:${server.address().port}`]);
    if(!expected.has(req.headers.host))fail(403,'仅允许本机地址访问。');
    if(req.headers.origin&&!expected.has(new URL(req.headers.origin).host))fail(403,'不允许跨站请求。');
    const url=new URL(req.url,'http://127.0.0.1'),p=url.pathname;
    req.actor=auth.current(req);management.observe(req,res);guardAdminRequest(req,p);
    if(await auth.handle(req,res,p,body,json))return;
    if((p.startsWith('/api/')||p.startsWith('/files/'))&&!req.actor)fail(401,'请先登录。');
    if(p==='/api/settings'&&req.method!=='GET'&&req.actor.role!=='admin')fail(403,'模型接口由管理员统一配置。');
    if(req.method==='POST'&&p==='/api/account/generation-estimate'){
      const b=await body(req),previous=b.id?find('projects',b.id):{};
      const project=validateDraft(b,previous);
      return json(res,200,estimateGeneration(project,cfg(),management.quote,management.imageDetails,store.list('jobs'),store.list('batches'),store.list('pointReservations')));
    }
    if(req.method==='POST'&&p==='/api/account/plan-estimate'){
      const b=await body(req);if(!['sets','aplus','single','clothing','video'].includes(b.kind))fail(400,'当前模块不支持策划估价。');
      const project=validateDraft(b,b.id?store.get('projects',b.id)||{}:{});
      if(cfg().modelEntries)project.globalImageModel=selectModel(cfg().modelEntries,'image',project.globalImageModel)?.model||'';
      return json(res,200,estimatePlan(project,{...cfg(),...publicSettings(cfg())},project.assetIds.map(k=>find('assets',k)),management.quote));
    }
    if(await setsLab.handle(req,res,p))return;
    if(await operations.handle(req,res,body,json))return;
    if(await management.handle(req,res,body,json))return;
    if(req.method==='GET'&&p==='/api/state')return json(res,200,{config:availableConfig(),talentOptions,talentJobs:store.list('talentJobs'),projectSpaces:store.list('projectSpaces').filter(s=>!s.deleted),assets:store.list('assets').filter(a=>!a.deleted).map(assetView),projects:store.list('projects').sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)),jobs:store.list('jobs'),batches:store.list('batches').map(b=>batchSummary(b,store.list('jobs'))),settings:req.actor.role==='admin'?publicSettings(cfg()):{...publicSettings(cfg()),baseUrl:'',imageBaseUrl:''}});

    if(req.method==='POST'&&p==='/api/talent-jobs'){
      const b=await body(req),project=find('projects',b.projectId);if(project.kind!=='clothing')fail(400,'请从服装套图中创建基准模特。');
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效的提交标识。');
      const existing=store.list('talentJobs').find(j=>j.requestId===b.requestId&&j.projectId===project.id);if(existing)return json(res,200,existing);
      const input=talentConfig(b.config);requireLive(cfg());
      if(store.list('talentJobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前服装企划已有模特正在生成，请等待完成。');
      const model=text(b.model||cfg().imageModel,120);if(!model)fail(400,'请先配置图片模型。');
      const job={id:id(),projectId:project.id,requestId:b.requestId,name:text(b.name,60).trim()||input.age+input.gender+'模特',config:input,prompt:talentPrompt(input),model,size:'1024x1536',quality:'auto',status:'queued',createdAt:now(),updatedAt:now()};
      store.put('talentJobs',job);void workTalents();return json(res,202,job);
    }
    if(req.method==='POST'&&p==='/api/assets'){
      const b=await body(req);if(typeof b.data!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.data))fail(400,'仅支持 JPG、PNG、WebP 图片。');
      const bytes=Buffer.from(b.data.split(',')[1],'base64');if(bytes.length>10*1024*1024||bytes.length<12)fail(400,'图片为空或超过 10MB。');
      const type=sniff(bytes);if(!type)fail(400,'文件内容不是支持的图片格式。');
      return json(res,201,assetView(await uploadUniqueAsset(bytes,b.name,type)));
    }
    if(req.method==='PATCH'&&p.startsWith('/api/assets/')){
      const a=find('assets',p.split('/')[3]),b=await body(req);if(b.name!==undefined)a.name=text(b.name,150)||a.name;if(b.deleted===true&&a.id!=='sample-product')a.deleted=true;
      return json(res,200,assetView(store.put('assets',a)));
    }
    if(req.method==='POST'&&p==='/api/projects'){return json(res,201,store.put('projects',validateDraft(await body(req))));}
    const spaceMatch=p.match(/^\/api\/project-spaces\/([^/]+)$/);
    if(spaceMatch&&['PATCH','DELETE'].includes(req.method)){
      const space=find('projectSpaces',spaceMatch[1]);if(space.deleted)fail(404,'项目不存在。');
      if(req.method==='PATCH'){const b=await body(req),name=typeof b.name==='string'?b.name.trim():'';if(!name||name.length>50)fail(400,'项目名称需为 1–50 个字符。');return json(res,200,store.put('projectSpaces',{...space,name,updatedAt:now()}));}
      store.transaction(()=>{store.put('projectSpaces',{...space,deleted:true,updatedAt:now()});for(const project of store.list('projects'))if(project.projectSpaceId===space.id)store.put('projects',{...project,projectSpaceId:null,updatedAt:now()});});
      return json(res,200,{deleted:true});
    }
    if(req.method==='POST'&&p==='/api/project-spaces'){
      const b=await body(req),name=typeof b.name==='string'?b.name.trim():'';
      if(!name||name.length>50)fail(400,'项目名称需为 1–50 个字符。');
      const project=find('projects',b.projectId);
      if(b.updatedAt&&b.updatedAt!==project.updatedAt)fail(409,'创作资料已更新，请重试。');
      const space={id:id(),name,createdAt:now()},saved={...project,projectSpaceId:space.id,updatedAt:now()};
      store.transaction(()=>{store.put('projectSpaces',space);store.put('projects',saved);});
      return json(res,201,{space,project:saved});
    }
    if(req.method==='POST'&&p==='/api/replica/prompt'){
      const b=await body(req);
      if(!['generate','image','video'].includes(b.mode)||typeof b.description!=='string'||b.description.length>2000||!Array.isArray(b.assetIds)||b.assetIds.length>6||new Set(b.assetIds).size!==b.assetIds.length)fail(400,'请检查提示词类型、说明和图片数量。');
      if(b.mode==='generate'&&!b.description.trim())fail(400,'请先描述你的需求。');
      if(b.mode!=='generate'&&!b.assetIds.length)fail(400,'请先添加要分析的图片或视频画面。');
      const assets=b.assetIds.map(k=>find('assets',k));
      if(assets.some(a=>a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime)))fail(400,'仅支持可用的 JPG、PNG、WebP 图片。');
      return json(res,200,{prompt:await draftReplicaPrompt(cfg(),b.mode,b.description,assets)});
    }
    if(req.method==='POST'&&p==='/api/replica/polish'){
      const b=await body(req);if(typeof b.prompt!=='string'||!b.prompt.trim()||b.prompt.length>2000)fail(400,'请填写 1–2000 字的补充说明。');
      return json(res,200,{prompt:await polishReplicaPrompt(cfg(),b.prompt)});
    }
    const whitebgMatch=p.match(/^\/api\/projects\/([^/]+)\/whitebg-generate$/);
    if(req.method==='POST'&&whitebgMatch){
      const project=find('projects',whitebgMatch[1]),b=await body(req);
      if(project.kind!=='whitebg')fail(400,'请从一键白底图进入。');
      const checked={...project,...whitebgFields(project,{},k=>store.get('assets',k))};
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
      const existing=store.list('batches').find(v=>v.kind==='whitebg'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(existing)return json(res,200,{batchId:existing.id,jobs:store.list('jobs').filter(j=>j.batchId===existing.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前仍有生成任务，请稍候。');
      if(project.mode==='live')requireLive(cfg());
      const queued=whitebgBatch(checked,cfg(),b.requestId);
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const retouchMatch=p.match(/^\/api\/projects\/([^/]+)\/retouch-(generate|polish)$/);
    if(req.method==='POST'&&retouchMatch){
      const project=find('projects',retouchMatch[1]),b=await body(req);
      if(project.kind!=='retouch')fail(400,'请从产品精修进入。');
      const checked={...project,...retouchFields(project,{},k=>store.get('assets',k))};
      if(retouchMatch[2]==='polish'){
        if(!checked.retouch.prompt.trim())fail(400,'请先填写修改要求。');
        const result=await smartTextPlan(cfg(),'将产品精修补充说明润色为清晰的中文指令，保持原意，仅优化质感与光影，严格保留商品结构、颜色、文字与标识。仅返回 JSON：{"prompt":"2000字以内的修改指令"}。原文：'+checked.retouch.prompt,checked.retouch.sourceIds.slice(0,1).map(k=>find('assets',k)));
        if(typeof result.prompt!=='string'||!result.prompt.trim()||result.prompt.length>2000)fail(400,'润色结果无效。');
        return json(res,200,{prompt:result.prompt});
      }
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
      const existing=store.list('batches').find(v=>v.kind==='retouch'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(existing)return json(res,200,{batchId:existing.id,jobs:store.list('jobs').filter(j=>j.batchId===existing.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前仍有生成任务，请稍候。');
      if(project.mode==='live')requireLive(cfg());
      const queued=retouchBatch(checked,cfg(),b.requestId);
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const anyeditMatch=p.match(/^\/api\/projects\/([^/]+)\/anyedit-(generate|polish)$/);
    if(req.method==='POST'&&anyeditMatch){
      const project=find('projects',anyeditMatch[1]),b=await body(req);
      if(project.kind!=='anyedit')fail(400,'请从万能改图进入。');
      const checked={...project,...anyeditFields(project,{},k=>store.get('assets',k))};
      if(anyeditMatch[2]==='polish'){
        if(!checked.anyedit.prompt.trim())fail(400,'请先填写修改要求。');
        const result=await smartTextPlan(cfg(),'将图像修改要求润色为清晰的中文编辑指令，保留原意与未修改部分，不扩充修改范围。仅返回 JSON：{"prompt":"2000字以内的修改指令"}。原文：'+checked.anyedit.prompt,[checked.anyedit.sourceId,checked.anyedit.referenceId].filter(Boolean).map(k=>find('assets',k)));
        if(typeof result.prompt!=='string'||!result.prompt.trim()||result.prompt.length>2000)fail(400,'润色结果无效。');
        return json(res,200,{prompt:result.prompt});
      }
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
      const existing=store.list('batches').find(v=>v.kind==='anyedit'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(existing)return json(res,200,{batchId:existing.id,jobs:store.list('jobs').filter(j=>j.batchId===existing.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前仍有生成任务，请稍候。');
      if(project.mode==='live')requireLive(cfg());
      const queued=anyeditBatch(checked,cfg(),b.requestId);
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const editingMatch=p.match(/^\/api\/projects\/([^/]+)\/aiediting-(generate|polish)$/);
    if(req.method==='POST'&&editingMatch){
      const project=find('projects',editingMatch[1]),b=await body(req);
      if(project.kind!=='aiediting')fail(400,'请从AI图片编辑进入。');
      const checked={...project,...editingFields(project,{},k=>store.get('assets',k))};
      if(editingMatch[2]==='polish'){
        if(!checked.aiediting.prompt.trim())fail(400,'请先填写修改要求。');
        const result=await smartTextPlan(cfg(),'将图像修改要求润色为清晰的中文编辑指令，保留原意与未修改部分，不扩充修改范围。仅返回 JSON：{"prompt":"2000字以内的修改指令"}。原文：'+checked.aiediting.prompt,[checked.aiediting.sourceId,checked.aiediting.referenceId].filter(Boolean).map(k=>find('assets',k)));
        if(typeof result.prompt!=='string'||!result.prompt.trim()||result.prompt.length>2000)fail(400,'润色结果无效。');
        return json(res,200,{prompt:result.prompt});
      }
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
      const existing=store.list('batches').find(v=>v.kind==='aiediting'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(existing)return json(res,200,{batchId:existing.id,jobs:store.list('jobs').filter(j=>j.batchId===existing.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前仍有生成任务，请稍候。');
      if(project.mode==='live')requireLive(cfg());
      const queued=editingBatch(checked,cfg(),b.requestId);
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const smartMatch=p.match(/^\/api\/projects\/([^/]+)\/smart-(plan|generate|polish)$/);
    if(req.method==='POST'&&smartMatch){
      const project=find('projects',smartMatch[1]),action=smartMatch[2],b=await body(req);
      if(project.kind!=='smart')fail(400,'请从单图创作下的智能创作进入。');
      const checked={...project,...smartFields({...project,smart:b.smart??project.smart},{},k=>store.get('assets',k))};
      if(action==='plan'){
        if(!checked.smart.prompt.trim())fail(400,'请先填写创意描述。');
        if(b.local===true){const directions=[['商品主视觉','突出商品主体，简洁背景，柔和棚拍光，保持商品外观与原有标识。'],['生活场景','根据使用需求设计自然场景，保持商品外观一致，不添加未经确认的商品属性。'],['材质细节','展示参考图可见的材质纹理与工艺细节，不虚构结构或功效。']];return json(res,200,{source:'local',tasks:normalizeSmartPlan({tasks:directions.map(([name,d])=>({name,prompt:checked.smart.prompt.slice(0,2700)+'\n'+d}))},checked)});}
        const result=await smartTextPlan(cfg(),smartPlanPrompt(checked),checked.assetIds.map(k=>find('assets',k)));
        return json(res,200,{source:'ai',tasks:normalizeSmartPlan(result,checked)});
      }
      if(action==='polish'){
        if(!checked.smart.prompt.trim())fail(400,'请先填写创意描述。');
        const result=await smartTextPlan(cfg(),'将以下商品图需求润色为清晰可执行的中文提示词，保持原意，不虚构商品事实。仅返回 JSON：{"prompt":"4000字内优化描述"}。用户原文：'+checked.smart.prompt,checked.assetIds.map(k=>find('assets',k)));
        if(typeof result.prompt!=='string'||!result.prompt.trim()||result.prompt.length>4000)fail(400,'润色服务返回的内容无效。');
        return json(res,200,{prompt:result.prompt});
      }
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
      const existing=store.list('batches').find(v=>v.kind==='smart'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(existing)return json(res,200,{batchId:existing.id,jobs:store.list('jobs').filter(j=>j.batchId===existing.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前创作仍有生成中的任务，请稍候。');
      if(project.mode==='live')requireLive(cfg());
      const queued=smartBatch(checked,cfg(),b.requestId);
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const replicaMatch=p.match(/^\/api\/projects\/([^/]+)\/replicate$/);
    if(req.method==='POST'&&replicaMatch){
      const project=find('projects',replicaMatch[1]),b=await body(req);if(project.kind!=='replica')fail(400,'请从图像复刻创建任务。');
      if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效的提交标识。');
      const previous=store.list('batches').find(v=>v.kind==='replica'&&v.projectId===project.id&&v.requestId===b.requestId);
      if(previous)return json(res,200,{batchId:previous.id,jobs:store.list('jobs').filter(j=>j.batchId===previous.id)});
      if(b.updatedAt!==project.updatedAt)fail(409,'创作参数已更新，请刷新后重试。');
      if(store.list('jobs').some(j=>j.projectId===project.id&&['queued','running'].includes(j.status)))fail(409,'当前创作仍有生成中的任务，请等待完成。');
      const checked={...project,...replicaFields(project,{},k=>store.get('assets',k))};
      const queued=replicaBatch(checked,cfg(),b.requestId);requireLive(cfg());
      store.transaction(()=>{store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));store.put('projects',{...project,workspaceClosed:false});});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const researchImageMatch=p.match(/^\/api\/projects\/([^/]+)\/research-image\/(\d+)$/);
    if(req.method==='GET'&&researchImageMatch){
      const project=find('projects',researchImageMatch[1]),source=project.webResearch?.sources?.[Number(researchImageMatch[2])];
      if(!source?.imageFile||! /^[a-f0-9-]{36}\.(?:png|jpg|webp)$/.test(source.imageFile))fail(404,'参考图片不存在。');
      const bytes=await readFile(path.join(DATA,'research',source.imageFile));res.writeHead(200,{'Content-Type':source.mime,'Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff'});res.end(bytes);return;
    }
    const pm=p.match(/^\/api\/projects\/([^/]+)(?:\/(plan|explore|analyze|visual|generate|export|leave|recommend-skus|rewrite-sku-task|review-marketing|research))?$/);
    if(pm){
      const project=find('projects',pm[1]),action=pm[2];
      if(project.kind==='setsLab')fail(400,'请使用策略实验版专用入口。');
      if(req.method==='POST'&&action==='research'){
        if(project.kind!=='sets')fail(400,'联网参考仅用于电商套图。');
        if(project.planningStatus==='running')fail(409,'请等待策划完成。');
        const webResearch=await runCommerceResearch(project,{force:true});
        const latest=find('projects',project.id);if(latest.updatedAt!==project.updatedAt)fail(409,'检索期间资料已修改，请重新检索。');
        return json(res,200,store.put('projects',{...latest,webResearch}));
      }
      if(req.method==='POST'&&action==='review-marketing'){
        const b=await body(req);
        if(project.kind!=='sets')fail(400,'营销检查仅用于电商套图。');
        if(project.planningStatus==='running')fail(409,'请等待策划完成。');
        if(b.updatedAt!==project.updatedAt)fail(409,'方案已修改，请刷新后再检查。');
        if(!project.cards.some(c=>c.id===b.cardId&&isMarketingTask(c)))fail(400,'请选择营销主图或首屏视觉任务。');
        if(store.list('jobs').some(j=>j.projectId===project.id&&j.cardId===b.cardId&&['running','queued'].includes(j.status)))fail(409,'该图正在生成，请完成后再优化。');
        if(project.researchEnabled!==false)project.webResearch=await runCommerceResearch(project);
        const prompt=marketingReviewPrompt(project,project,{cardId:b.cardId,improve:true});
        const out=await textPlan(cfg(),prompt,project.assetIds.map(k=>find('assets',k)));
        const reviewed=applyMarketingReview(project,out,{cardId:b.cardId});
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'检查期间方案已修改，已保留你的修改，请重新检查。');
        return json(res,200,store.put('projects',{...reviewed,updatedAt:now()}));
      }
      if(req.method==='POST'&&action==='explore'){
        if(project.kind!=='sets')fail(400,'探索新方向仅用于电商套图。');
        const b=await body(req);
        if(typeof b.requestId!=='string'||! /^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'缺少有效提交标识。');
        const existing=store.list('projects').find(p=>p.explorationSourceId===project.id&&p.explorationRequestId===b.requestId);
        if(existing)return json(res,200,existing);
        if(project.planningStatus==='running')fail(409,'请等待当前策划完成。');
        if(b.updatedAt!==project.updatedAt)fail(409,'资料已更新，请刷新后重试。');
        if(!project.product.trim()||!productAssetIds(project).length)fail(400,'请先填写商品名称并添加商品图片。');
        if(productAssetIds(project).every(k=>find('assets',k).mime==='image/svg+xml'))fail(400,'示例素材仅用于本地演示，请上传实际商品图片后探索新方向。');
        if(!publicSettings(cfg()).textReady)fail(400,'探索新方向需要先配置文本模型。');
        const seed=explorationSeed(project,explorationHistory(project,store.list('projects'),store.list('batches')),b.requestId,id(),now());
        seed.textMode='live';
        const next=validateDraft(seed,seed);
        store.transaction(()=>{store.put('projects',{...project,retainedForExploration:true});store.put('projects',next);});
        return json(res,201,next);
      }
      if(req.method==='POST'&&action==='rewrite-sku-task'){
        if(project.planningStatus==='running')fail(409,'请等待策划完成。');
        const b=await body(req),old=project.cards.find(c=>c.id===b.cardId);if(!old)fail(404,'任务不存在。');
        if(store.list('jobs').some(j=>j.projectId===project.id&&j.cardId===old.id&&['running','queued'].includes(j.status)))fail(409,'该图正在生成，请完成后再更新方案。');
        const card=normalizeTask(old,old.index,project,config);
        const prompt=skuRewritePrompt(project,card);
        const out=await textPlan(cfg(),prompt,card.referenceAssetIds.map(id=>find('assets',id)));
        const rewritten=applySkuRewrite(card,out);
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'更新期间方案已修改，原修改已保留，请重试。');
        return json(res,200,store.put('projects',{...project,cards:project.cards.map(c=>c.id===old.id?rewritten:c),updatedAt:now()}));
      }
      if(req.method==='POST'&&action==='recommend-skus'){
        if(project.planningStatus==='running')fail(409,'请等待策划完成。');
        if(store.list('jobs').some(j=>j.projectId===project.id&&['running','queued'].includes(j.status)))fail(409,'图片正在生成，请完成后再推荐 SKU。');
        const prompt=skuRecommendationPrompt(project);
        const out=await textPlan(cfg(),prompt,project.assetIds.map(id=>find('assets',id)));
        const cards=applySkuRecommendation(project,out);
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'推荐期间方案已修改，已保留你的修改，请重新推荐。');
        return json(res,200,store.put('projects',{...project,cards,updatedAt:now()}));
      }
      if(req.method==='POST'&&action==='leave'){
        const generated=store.list('jobs').some(j=>j.projectId===project.id)||store.list('batches').some(b=>b.projectId===project.id);
        if(project.kind!=='replica'&&!generated&&!project.workspaceReset&&!project.cards?.length&&!project.planningStatus)store.put('projects',{...project,workspaceClosed:true});
        return json(res,200,{generated});
      }
      if(req.method==='PUT'&&!action){const b=await body(req);if(project.planningStatus==='running')fail(409,'该企划正在策划，完成后再修改资料。');if(b.updatedAt&&b.updatedAt!==project.updatedAt)fail(409,'方案已在其他页面更新，请刷新后重试。');return json(res,200,store.put('projects',validateDraft(b,project)));}
      if(req.method==='GET'&&!action)return json(res,200,project);
      if(req.method==='POST'&&action==='plan'&&['aiediting','smart','replica','whitebg','retouch','anyedit'].includes(project.kind))fail(400,'请使用当前模块的专用策划入口。');
      if(req.method==='POST'&&action==='plan'){
        if(project.planningStatus==='running')fail(409,'该企划正在策划，请等待完成。');
        planningProjectId=project.id;
        store.put('projects',{...project,workspaceClosed:false,planningStatus:'running',planningError:'',planningStartedAt:now()});
      }
      if(req.method==='POST'&&action==='plan'&&project.kind==='clothing'){
        if(!project.assetIds.length||!project.modelAssetId)fail(400,'请添加服装图片并选择基准模特。');
        const refs=[...project.assetIds,project.modelAssetId].map(k=>find('assets',k));
        const useAI=project.textMode!=='demo'&&publicSettings(cfg()).textReady;
        if(project.textMode==='live'&&!useAI)fail(400,'请先配置文本识图模型。');
        const out=useAI?await textPlan(cfg(),clothingPrompt(project),[find('assets',project.modelAssetId),...project.assetIds.map(k=>find('assets',k))],7):null;
        const plan=clothingPlan(project,config,out);
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'策划期间资料已修改，请重新策划。');
        const saved=store.put('projects',{...project,...plan,workspaceClosed:false,planningStatus:'ready',planningError:'',planningStartedAt:find('projects',project.id).planningStartedAt,clothingStale:false,clothingPlanSignature:clothingSignature(project),planSource:useAI?'ai':'manual',updatedAt:now()});
        if(project.executionMode==='auto'){if(!useAI)return json(res,200,{...saved,autoSubmission:{status:'blocked',error:'本地场景草案已保存，请确认提示词后再生成。'}});try{const queued=enqueue({...saved,mode:'live'},{});void work();return json(res,200,{...saved,mode:'live',autoSubmission:{status:'queued',batchId:queued.batchId}});}catch(e){return json(res,200,{...saved,autoSubmission:{status:'blocked',error:e.message}});}}
        return json(res,200,saved);
      }
      if(req.method==='POST'&&['plan','analyze','visual'].includes(action)){
        
        if(!project.assetIds.length)fail(400,'请先添加商品图片。');
        const refs=(action==='analyze'?project.assetIds:productAssetIds(project)).map(k=>find('assets',k));
        const textMode=project.textMode||'auto';
        const useAI=textMode==='live'||(textMode==='auto'&&publicSettings(cfg()).textReady&&refs.some(a=>a.mime!=='image/svg+xml'));
        if(action==='analyze'||action==='visual'){
          const visual=action==='visual',timingKey=visual?'visualTiming':'analysisTiming';
          if(!useAI)return json(res,200,{source:'manual',brief:project.brief,style:project.style,project,message:'当前为手动资料模式，原有商品资料已保留。切换 AI 识图后可读取商品图片。'});
          const analysisStartedAt=now(),analysisStart=performance.now();
          let out;
          try{out=visual?formatStyleDirections(await textPlan(cfg(),visualStylePrompt(project),refs)):formatProductBrief(await textPlan(cfg(),productBriefPrompt(project)+(project.kind==='sets'&&project.multiSku?'\n多SKU商品资料：'+JSON.stringify(project.skus)+'。仅提炼共用卖点，单款参数不得当成全部款式的共用事实。':'') ,refs),project.material,project.temperatureRange,project,{legacy:true});}
          catch(e){const latest=find('projects',project.id);store.put('projects',{...latest,[timingKey]:{startedAt:analysisStartedAt,completedAt:now(),durationMs:Math.round(performance.now()-analysisStart),status:'failed',model:cfg().textModel,error:text(e.message,500)}});throw e;}
          const analysisTiming={startedAt:analysisStartedAt,completedAt:now(),durationMs:Math.round(performance.now()-analysisStart),status:'succeeded',model:cfg().textModel};
          const latest=find('projects',project.id);if(analysisInputKey(latest,{visual})!==analysisInputKey(project,{visual})){const message='识图期间商品资料已修改，原资料已保留，请重新识图。';store.put('projects',{...latest,[timingKey]:{...analysisTiming,status:'failed',error:message}});fail(409,message);}
          if(visual){const saved=store.put('projects',{...latest,styleDirections:out,selectedStyleDirectionId:null,visualTiming:analysisTiming,visualAssetIds:project.assetIds,visualSource:'ai',updatedAt:now()});return json(res,200,{source:'ai',project:saved});}
          const saved=store.put('projects',{...latest,product:project.product||text(out.product,120),brief:text(out.brief),productUnderstanding:null,materialRecommendations:out.materialRecommendations,materialRecommendationAssetIds:[...project.assetIds],analysisSource:'ai',analysisModel:cfg().textModel,analysisAssetIds:project.assetIds,analysisAt:now(),analysisEdited:false,analysisTiming,updatedAt:now()});
          return json(res,200,{brief:saved.brief,style:saved.style,source:'ai',project:saved});
        }
        if(!project.product.trim())fail(400,'请填写商品名称。');
        let plan,source='demo';
        if(project.kind==='video')plan={globalVisualDirection:project.style,cards:localPlan(project)};
        else if(project.executionMode==='quick'){if(project.planningMode!=='free')fail(400,'极速出图仅限自由组合');plan=presetPlan(project,config);source='quick';}
        else if(useAI){if(project.kind==='sets'&&project.researchEnabled!==false)project.webResearch=await runCommerceResearch(project);plan=structuredPlan(await textPlan(cfg(),galleryPrompt(project),project.assetIds.map(k=>find('assets',k))),project,config,{requireStrategy:project.kind==='sets'});source='ai';if(project.kind==='sets'&&project.explorationPending){plan=applyExplorationReview(plan,await textPlan(cfg(),explorationReviewPrompt(project,plan),project.assetIds.map(k=>find('assets',k))));}}
        else plan=presetPlan(project,config);
        if(source==='ai'&&project.kind==='sets'){
          const reviewPrompt=marketingReviewPrompt(project,plan);
          if(reviewPrompt)plan=applyMarketingReview(plan,await textPlan(cfg(),reviewPrompt,project.assetIds.map(k=>find('assets',k))));
        }
        if(find('projects',project.id).updatedAt!==project.updatedAt)fail(409,'策划期间企划已修改，请重新生成方案。');
        const saved=store.put('projects',{...project,...plan,...(project.explorationPending?{explorationPending:false}:{}),workspaceClosed:false,planningStatus:'ready',planningError:'',planningStartedAt:find('projects',project.id).planningStartedAt,planSource:source,planModel:source==='ai'?cfg().textModel:null,planningState:{schemaVersion:2,planningMode:project.planningMode||'smart',executionMode:project.executionMode||'confirm',directionCounts:project.directionCounts,categoryTemplate:project.categoryTemplate},updatedAt:now()});
        if(project.kind!=='video'&&['auto','quick'].includes(project.executionMode)){try{const queued=enqueue(saved,{});void work();return json(res,200,{...saved,autoSubmission:{batchId:queued.batchId,status:'queued'}});}catch(e){return json(res,200,{...saved,autoSubmission:{status:'blocked',error:e.message}});}}
        return json(res,200,saved);
      }
      if(req.method==='POST'&&action==='generate'){
        const queued=enqueue(project,await body(req));json(res,202,queued);void work();return;
      }
      if(req.method==='GET'&&action==='export'){
        const successful=store.list('jobs').filter(j=>j.projectId===project.id&&j.status==='succeeded');
        const files=[{name:'project.json',data:JSON.stringify(project,null,2)},{name:'batches.json',data:JSON.stringify(store.list('batches').filter(b=>b.projectId===project.id),null,2)},{name:'README.txt',data:'Shelfie导出。mode=demo 的结果为本地原图排版，非 AI 生成。生成结果应人工复核商品一致性和描述真实性。'}];
        for(const [i,j]of successful.entries()){const a=find('assets',j.resultId);files.push({name:`${String(i+1).padStart(2,'0')}-${j.mode}${path.extname(a.filename)}`,data:await readFile(a.diskPath)});}
        const bytes=zip(files);res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="shiguang-project.zip"'});res.end(bytes);return;
      }
    }
    const retryMatch=p.match(/^\/api\/jobs\/([^/]+)\/retry$/);
    if(req.method==='POST'&&retryMatch){
      const job=find('jobs',retryMatch[1]);
 const retryProject=find('projects',job.projectId);if(retryProject.kind==='setsLab'){if(job.textEdit)fail(400,'请重新提交文字编辑。');const currentCard=retryProject.cards.find(c=>c.id===job.cardId);if(!currentCard)fail(409,'方案已变更，请重新生成。');labGate(retryProject,[currentCard],store.list('jobs'));if(labExecution(retryProject,currentCard)!==job.prompt)fail(409,'文案已变更，请按当前方案重新生成。');}
      if(job.status!=='failed')fail(409,'仅失败任务可以重试，请等待当前任务完成。');
      if(job.mode==='live')requireLive(cfg());
      const queued=store.transaction(()=>{management.requireImageBalance([job]);return store.put('jobs',{...job,status:'queued',timing:null,startedAt:null,completedAt:null,error:null,attempts:(job.attempts||1)+1,updatedAt:now()});});
      json(res,202,{job:queued});void work();return;
    }
    const visualReviewMatch=p.match(/^\/api\/jobs\/([^/]+)\/visual-review$/);
    if(req.method==='POST'&&visualReviewMatch){
      const job=find('jobs',visualReviewMatch[1]),project=store.get('batches',job.batchId)?.snapshot||find('projects',job.projectId);
      if(!['sets','setsLab'].includes(project.kind))fail(400,'成图检查仅用于电商套图。');
      const report=await reviewGeneratedImage(job,project);
      return json(res,200,report);
    }
    const editQuote=source=>{const project=find('projects',source.projectId),details=management.imageDetails(source,project);const c=cfg();if(c.modelEntries&&!c.modelEntries.some(m=>m.type==='image'&&m.enabled&&m.model===details.model))details.model=c.imageModel;return {...details,cost:management.quote('image_textedit',details).cost,balance:management.wallet(req.actor.id).balance};};
    const editEstimateMatch=p.match(/^\/api\/jobs\/([^/]+)\/edit-text\/estimate$/);
    if(req.method==='GET'&&editEstimateMatch){const source=find('jobs',editEstimateMatch[1]);if(source.status!=='succeeded'||source.mode!=='live'||!source.resultId)fail(400,'请选择已完成的 AI 图片。');return json(res,200,editQuote(source));}
    const editMatch=p.match(/^\/api\/jobs\/([^/]+)\/edit-text$/);
    if(req.method==='POST'&&editMatch){
      const source=find('jobs',editMatch[1]);
      if(!source.resultId)fail(400,'图片尚未生成完成。');
      const project=find('projects',source.projectId),asset=find('assets',source.resultId),b=await body(req);
      if(project.kind==='setsLab'){
       const current=project.cards.find(c=>c.id===source.cardId);if(!current)fail(409,'方案已变更，请重新生成。');
       labGate(project,[current],store.list('jobs'));if(labExecution(project,current)!==source.prompt)fail(409,'旧图片不属于当前确认方案，请重新生成。');
       fail(409,'策略实验版请先在卡片刷新并锁定新文案，再重新生成，避免改字绕过文案原文锁定。');
      }
      const original=b.mode==='image'?productReferenceJob(source,k=>store.get('jobs',k)):null;
      const originalProject=original?(store.get('batches',original.batchId)?.snapshot||project):project;
      const productReferences=original?original.assetIds.filter(k=>{const a=find('assets',k);return !a.deleted&&a.mime!=='image/svg+xml';}):[];
      const queued=textEditBatch(source,asset,originalProject,b,productReferences);requireLive(cfg());
      if(!source.model&&!cfg().imageModel)fail(400,'请先配置图片生成模型。');
      if(store.list('jobs').some(j=>j.textEdit?.sourceJobId===source.id&&['queued','running'].includes(j.status)))fail(409,'此图片已有文字修改正在执行，请等待完成。');
      const currentQuote=editQuote(source);
      if(b.quotedCost!==undefined&&(Number(b.quotedCost)!==currentQuote.cost||b.quotedModel!==currentQuote.model||b.quotedResolution!==currentQuote.resolution))fail(409,'编辑价格或模型已更新，请查看最新报价后再次提交。');
      store.transaction(()=>{management.requireImageBalance(queued.jobs);store.put('batches',queued.batch);queued.jobs.forEach(j=>store.put('jobs',j));});
      json(res,202,{batchId:queued.batch.id,jobs:queued.jobs});void work();return;
    }
    const deleteMatch=p.match(/^\/api\/(batches|jobs)\/([^/]+)$/);
    if(req.method==='DELETE'&&deleteMatch)return json(res,200,deleteTask(store,deleteMatch[1],deleteMatch[2]));
    const bm=p.match(/^\/api\/batches\/([^/]+)\/(retry|restore|export)$/);
    if(bm){const batch=find('batches',bm[1]);const action=bm[2];
      if(req.method==='POST'&&action==='retry'){
        const jobs=store.list('jobs').filter(j=>j.batchId===batch.id);if(jobs.some(j=>['queued','running'].includes(j.status)))fail(409,'此批次仍在执行，请稍后重试失败项。');
        const failed=jobs.filter(j=>j.status==='failed');if(batch.snapshot.kind==='setsLab'){const current=find('projects',batch.projectId),cards=failed.map(j=>current.cards.find(c=>c.id===j.cardId));if(cards.some(c=>!c))fail(409,'方案已变更，请重新生成。');labGate(current,cards,store.list('jobs'));if(failed.some((j,i)=>labExecution(current,cards[i])!==j.prompt))fail(409,'方案已变更，请按当前方案重新生成。');}if(!failed.length)fail(400,'此批次没有失败项。');if(failed.some(j=>j.mode==='live'))requireLive(cfg());
        store.transaction(()=>{management.requireImageBalance(failed);for(const j of failed)store.put('jobs',{...j,status:'queued',timing:null,startedAt:null,completedAt:null,error:null,attempts:(j.attempts||1)+1,updatedAt:now()});});json(res,202,{retried:failed.length});void work();return;
      }
      if(req.method==='POST'&&action==='restore'){
        if(batch.snapshot.kind==='setsLab')fail(400,'请在实验版新建企划。');
        const restored=validateDraft({...batch.snapshot,name:batch.projectName+' · 历史副本'},{...batch.snapshot,id:id(),createdAt:now()});return json(res,201,store.put('projects',restored));
      }
      if(req.method==='GET'&&action==='export'){
        const jobs=store.list('jobs').filter(j=>j.batchId===batch.id);const files=[{name:'batch.json',data:JSON.stringify({...batch,jobs},null,2)},{name:'README.txt',data:'mode=demo 的结果为原图排版，非 AI 生成。批次快照不随草稿后续编辑改变。'}];
        for(const j of jobs.filter(j=>j.status==='succeeded')){const a=find('assets',j.resultId);files.push({name:j.id+path.extname(a.filename),data:await readFile(a.diskPath)});}
        res.writeHead(200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="shiguang-batch.zip"'});res.end(zip(files));return;
      }
    }
    if(req.method==='GET'&&p==='/api/settings')return json(res,200,publicSettings(cfg()));
    if(req.method==='POST'&&p==='/api/settings/models/test'){
      const input=await body(req),prev=store.get('settings','provider')||{};
      const entries=modelEntries(prev,settings(prev),config.imageModels||[]);
      const model=entries.find(m=>m.id===input.id);if(!model)fail(404,'模型不存在，请刷新后重试。');
      const shared=settings({...prev,models:undefined});
      const testId='admin-model-test:'+id();
      const result=await management.costs.run({userId:req.actor.id,feature:model.type==='image'?'image_single':'text_help',model:model.model,resolution:model.type==='image'?'1K':'text',reference:testId},()=>testModelGeneration(model,shared));
      management.audit(req.actor.id,'实际测试模型调用',{status:result.status==='success'?'success':'failed',resourceName:model.model,resourceId:testId});
      return json(res,200,result);
    }
    if(p==='/api/settings/models'){
      const prev=store.get('settings','provider')||{},entries=modelEntries(prev,settings(prev),config.imageModels||[]);
      if(req.method==='GET')return json(res,200,{models:safeModels(entries),textModel:cfg().textModel,imageModel:cfg().imageModel,managed:Array.isArray(prev.models),sharedSettings:publicSettings(settings({...prev,models:undefined}))});
      if(req.method==='POST'){
        const input=await body(req),models=saveModel(entries,input);
        store.put('settings',{...prev,id:'provider',models});
        management.audit(req.actor.id,'更新模型启停与配置',{status:'success',resourceName:input.model||entries.find(m=>m.id===input.id)?.model});
        return json(res,200,{models:safeModels(models),textModel:cfg().textModel,imageModel:cfg().imageModel,managed:true});
      }
    }
    if(req.method==='POST'&&p==='/api/settings'){
      const b=await body(req),prev=store.get('settings','provider')||{};
      for(const k of ['baseUrl','imageBaseUrl'])if(b[k]){let u;try{u=new URL(b[k]);}catch{fail(400,'请输入有效的接口 Base URL。');}if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)fail(400,'接口地址格式无效。');}
      const saved={...prev,id:'provider'};for(const k of ['baseUrl','textModel','imageModel','imageBaseUrl'])saved[k]=Object.hasOwn(b,k)?text(b[k],500).trim():prev[k]||'';
      for(const k of ['apiKey','imageApiKey'])saved[k]=b['clear'+k]?'':text(b[k],2000).trim()||prev[k]||'';
      store.put('settings',saved);return json(res,200,publicSettings(cfg()));
    }
    if(req.method==='GET'&&p.startsWith('/files/')){
      const a=find('assets',p.split('/')[2]);if(a.deleted)fail(404,'图片已删除。');const bytes=await readFile(a.diskPath);
      res.setHeader('Content-Type',a.mime);res.setHeader('Cache-Control','private, max-age=3600');
      if(url.searchParams.has('download'))res.setHeader('Content-Disposition',`attachment; filename="${a.filename}"`);
      res.end(bytes);return;
    }
    if(req.method==='GET'&&['/','/index.html',ADMIN_ENTRY,ADMIN_ENTRY+'/','/admin.js','/provider-admin.js','/admin.css','/costs.js','/memberships-admin.js','/shop.js','/plan-cost.js','/plan-cost.css','/management.js','/management.css','/auth.js','/auth.css','/auth-product.svg','/app.js','/sets-lab.js','/sets-lab.css','/boot.js','/smart.js','/smart.css','/retouch.js','/retouch.css','/whitebg.js','/whitebg.css','/anyedit.js','/anyedit.css','/aiediting.js','/aiediting.css','/talent.js','/talent.css','/clothing.js','/clothing.css','/replica.js','/replica.css','/style.css','/brand-icon.svg'].includes(p)){
      const file=[ADMIN_ENTRY,ADMIN_ENTRY+'/'].includes(p)?'/admin.html':p==='/'?'/index.html':p;res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',MIME[path.extname(file)]);res.end(await readFile(path.join(ROOT,'public',file)));return;
    }
    fail(404,'页面或接口不存在。');
  }catch(e){if(planningProjectId){const p=store.get('projects',planningProjectId);if(p?.planningStatus==='running')store.put('projects',{...p,workspaceClosed:false,planningStatus:'failed',planningError:text(e.message,800)});}if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:text(e.message,800)});else res.end();}
}));
const port=Number(process.env.PORT||4318);
server.listen(port,'127.0.0.1',()=>{console.log(`Shelfie http://127.0.0.1:${server.address().port} | 本地存储 ${DATA} | 外部模型请求 ${cfg().allowed?'已启用':'已关闭'}`);process.parentPort?.postMessage({type:'ready',port:server.address().port});});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`端口 ${port} 已占用，请更改 PORT。`:e.message);process.exitCode=1;});
