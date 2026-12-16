import {createHash,randomUUID} from 'node:crypto';
import {directionPlanningInput} from '../public/visual-directions.js';
import {readFile} from 'node:fs/promises';
import {confirmedSpecs} from './sets-copy.mjs';
import {selectedSetsStrategy} from './sets-strategy-selection.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fragment=value=>value===undefined?'[missing]':typeof value==='string'?value:JSON.stringify(value);
const fail=(message,field='$',value)=>{throw Object.assign(new Error(message),{status:409,code:'PHOTOGRAPHY_STRUCTURE_INVALID',validation:{field,fragment:fragment(value)}});};
const text=value=>typeof value==='string'?value.trim():'';
const required=(value,label,field=label)=>{if(!text(value)||value.length>2000)fail('拍摄说明缺少有效的'+label+'。',field,value);return value.trim();};
const principleFields=['purpose','scenes','props','lighting','camera','visibleParts'];
const generationBoundary='逐张拍摄说明生成边界：只安排场景、非必要装饰道具的取舍、光线来源与方向、相机高度与角度，并说明必须可见的商品本体部位。使用场景可呈现购买动机和用户资料明确支持的动作或商品状态。不得擅自改变已有动作、商品状态、文案或香烟规则。已固定purpose必须逐字照抄，使用图写出场合可见线索。不要把禁止装饰道具扩展成禁止饮品或人物。光线根据任务具体安排，自然光与人工光均可；不默认窗边柔光不等于只能柔化人工光、只能棚拍或禁止自然光。props为空时，scene、lighting、camera、visibleParts均不得夹带未列出的装饰物；不以白花、绿叶、餐巾、通用木质餐桌等无依据布景兜底。只输出约定字段，不输出任何额外指令字段。';
function exactFields(row,allowed,path){
 if(!row||typeof row!=='object'||Array.isArray(row))fail('拍摄说明字段必须是对象。',path,row);
 for(const key of Object.keys(row))if(!allowed.includes(key))fail('拍摄说明包含越界或未知字段。',path+'.'+key,row[key]);
}
// Evidence identifiers are structural references, not a prose similarity test.
function propSource(sources,id){
 if(typeof id!=='string')return null;
 if(Object.hasOwn(sources,id))return id;
 // Some responses cite a verbatim brief excerpt instead of the scene key.
 const quote=/^briefReference\s*[:：]\s*(.+)$/u.exec(id.trim())?.[1].trim();
 if(quote&&sources['brief-scene']?.includes(quote))return 'brief-scene';
 return null;
}

function briefScene(brief){
 const lines=String(brief||'').split(/\r?\n/);
 const scene=[];
 let inside=false;
 for(const line of lines){
  const title=line.trim().replace(/^#{1,6}\s*/,'').replace(/\*\*/g,'').replace(/^\d+[.、．]\s*/,'');
  if(/^期望场景(?:\s*建议)?\s*[:：]?$/.test(title)){inside=true;continue;}
  if(!inside)continue;
  if(/^(产品名称|核心卖点|适用人群|具体参数|资料核对提醒|目标平台及平台风格|视觉风格)\s*[:：]?/.test(title)||/^\s*\d+[.、．]/.test(line))break;
  scene.push(line);
 }
 return scene.join('\n').trim();
}

const tasksOf=p=>(p.cards||[]).map(c=>({id:c.id,outputKind:c.outputKind||'main',typeId:c.typeId||'',cateName:c.cateName||'',purpose:c.goal||c.role||c.title,referenceAssetIds:c.referenceAssetIds||[],skuIds:c.skuIds||[]}));
const countOf=p=>p.mainCount!==undefined?Number(p.mainCount)+Number(p.detailCount):Number(p.count)||p.cards?.length||1;
const mainCountOf=p=>p.mainCount===undefined?countOf(p):Number(p.mainCount);
const bindReferences=(p,slot,i)=>{
 const skuIds=p.multiSku?(slot.skuIds?.length?slot.skuIds:i===0?(p.skus||[]).map(s=>s.id):[p.skus?.[(i-1)%(p.skus?.length||1)]?.id].filter(Boolean)):[];
 const referenceAssetIds=p.multiSku?[...new Set((p.skus||[]).filter(s=>skuIds.includes(s.id)).flatMap(s=>s.assetIds))]:slot.referenceAssetIds?.length?slot.referenceAssetIds:p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec');
 return {...slot,skuIds,referenceAssetIds};
};
const evidenceRules=generationBoundary+'只依据商品参考图中的商品本体、已确认事实、用户明确要求、已确认购买理由和本张任务。商品图用于识别商品本身，不继承原图背景、道具、布景、光源或机位。沿用用户选中方向的场景和光线建议，按本张目的选择取景。不得把白花、窗边柔光、通用木质餐桌、绿叶、餐巾等作为无依据默认或兜底；场景必须服务任务和购买理由，没有依据的装饰道具不加，道具允许为空。主图和详情图都按购买理由与选定视觉方向策划。购买理由有明确使用场合时，每张可自由策划的主图都在该场合中呈现商品，用可见的环境线索、商品状态或使用关系突出本张购买理由，让商品在缩略图中清晰可辨。多张主图各选不同的表现重点，再据此安排机位和景别，不默认分成白底陈列、素底陈列、虚化背景陈列。用户指定的白底、模块用途、已定任务和明确构图优先。商品事实、用户明确要求和既有玻璃还原规则继续有效；本步骤不改变酒液、气泡、手持、人物、文案或香烟的既有规则，不输出上图文案，不新增使用动作。不做品类知识库，不套固定五屏模板，不分配没有材料依据的对比、赠品、工艺或性能证明任务。';
export const photographyPriority='拍摄说明的适用边界：以下为本轮拍摄约束，覆盖旧单图提示词、旧整套指导及视觉方向中冲突的模板场景、无依据装饰道具、光线来源与方向、相机高度与角度；逐项执行所列具体安排，不再另造白花、窗边柔光或通用木质餐桌棚拍。没有任务依据的道具不增加；不删除有依据且任务所必需的道具。商品事实、用户明确要求、既有玻璃还原规则优先且继续有效；不借此改变酒液、气泡、手持、人物、文案及香烟规则。';

// No style/direction, audience, copy, saved prompt or generated image is a dependency.
export function photographyBasis(p,images){
 const strategy=selectedSetsStrategy(p),chosen=strategy?.directions?.find(d=>d.id===strategy.selectedId);
 if(!chosen)fail('请先确认当前商品的购买理由，再生成拍摄说明。');
 const facts=confirmedSpecs(p).map(({label,value,skuId})=>({label,value,skuId:skuId||null}));
 const sellingPoints=text(p.evidenceSellingPoints),requirements=text(p.userRequirements);
 const reasons={id:chosen.id,motivation:chosen.motivation,occasion:chosen.occasion,basis:chosen.basis};
 const sources=Object.fromEntries([
  ...images.map(a=>['image:'+a.id,'商品参考图中的可见商品本体']),
  ...facts.map((f,i)=>['fact:'+i,f.label+'：'+f.value]),
  ...(sellingPoints?[['selling-points',sellingPoints]]:[]),
  ...(requirements?[['requirements',requirements]]:[]),['purchase-reason',[chosen.motivation,chosen.occasion,...(chosen.basis||[])].filter(Boolean).join('；')]
 ]);
 return {product:p.product||'',images,confirmedFacts:{specifications:facts,sellingPoints},userRequirements:requirements,purchaseReason:reasons,
  taskConfiguration:{mode:p.planningMode||'smart',count:countOf(p),mainCount:mainCountOf(p),detailCount:countOf(p)-mainCountOf(p),
   ...(p.planningMode==='free'?{freeTypes:p.freeTypes||null,directionCounts:p.directionCounts||null}:{}),
   ...(p.planningMode==='category'?{categoryTemplate:p.categoryTemplate}:{}),
   skus:p.multiSku?(p.skus||[]).map(s=>({id:s.id,assetIds:s.assetIds,specs:s.specs,material:s.material})):[]},sources};
}
export async function photographyImages(p,assets){
 const ids=p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec');
 return Promise.all(ids.map(async id=>{
  const a=assets.find(a=>a.id===id&&!a.deleted);if(!a)fail('拍摄说明的商品参考图已变化。');
  const contentHash=a.contentHash||(a.diskPath?createHash('sha256').update(await readFile(a.diskPath)).digest('hex'):null);
  if(!contentHash)fail('无法核对商品参考图内容。');
  return {id,contentHash};
 }));
}
export function parsePhotographyPrinciples(out){
 exactFields(out,['principles'],'$');
 const row=out.principles;exactFields(row,principleFields,'principles');
 return Object.fromEntries(principleFields.map(k=>[k,required(row[k],k,'principles.'+k)]));
}
export function photographyTasksPrompt(basis,direction,skeleton){
 return '为普通电商套图一次完成任务分配和逐张六项拍摄说明。'+evidenceRules+
 '\n任务id和主图/详情归属已由程序固定，逐项原样返回，不能增删、合并、排序或替换。purpose已填写时必须原样沿用，不重新分配；purpose为空时，先按当前事实、购买理由和实际张数确定本张表现什么，再为该任务写六项。任务分配本身只定表现目的，不写场景、用光或文案。不得套固定五屏职责，不凑没有依据的对比、赠品或工艺。任务允许且购买理由有明确使用场合时，分配相应使用展示图；局部详情仅要求目标部位和必要相邻结构可见。props只列完成本张任务不可缺少的道具，每项附本资料sources中支持该道具用途的来源标识；商品图背景里的物件不是道具依据。没有必要道具返回空数组。\n资料：'+JSON.stringify(basis)+'\n选中的视觉方向：'+JSON.stringify(direction)+'\n固定任务槽位：'+JSON.stringify(skeleton)+
 '\n只返回 JSON {tasks:[{id:"原样任务id",purpose:"表现目的",scene:"具体场景及其任务关系",props:[{name:"必要道具",basis:["sources中的来源标识"]}],lighting:"光线来源与方向",camera:"相机大致高度和角度",visibleParts:"必须看见的商品部位"}]}。';
}
export function parsePhotographyTasks(out,skeleton,sources){
 exactFields(out,['tasks'],'$');
 if(!Array.isArray(out.tasks)||out.tasks.length!==skeleton.length)fail('逐张拍摄说明数量与任务不一致。','tasks',out.tasks);
 return skeleton.map((slot,i)=>{
  const row=out.tasks[i],path='tasks['+i+']';
  exactFields(row,['id','purpose','scene','props','lighting','camera','visibleParts'],path);
  if(row.id!==slot.id)fail('逐张拍摄说明的稳定任务标识不匹配。',path+'.id',row.id);
  const purpose=required(row.purpose,'表现目的',path+'.purpose');
  if(slot.purpose&&row.purpose!==slot.purpose)fail('拍摄说明不得重新分配已定任务。',path+'.purpose',row.purpose);
  if(!Array.isArray(row.props)||row.props.length>10)fail('必要道具必须是数组，无必要道具时留空。',path+'.props',row.props);
  const props=row.props.map((prop,j)=>{
   const propPath=path+'.props['+j+']';exactFields(prop,['name','basis'],propPath);
   if(!Array.isArray(prop.basis)||!prop.basis.length)fail('必要道具缺少本轮材料依据。',propPath+'.basis',prop.basis);
   const basis=prop.basis.map((id,k)=>{
    const source=propSource(sources,id);
    if(!source)fail('第'+(i+1)+'张图的道具“'+text(prop.name).slice(0,40)+'”缺少本轮材料依据。',propPath+'.basis['+k+']',id);
    return source;
   });
   return {name:required(prop.name,'道具名称',propPath+'.name'),basis:[...new Set(basis)]};
  });
  const body=Object.fromEntries(['scene','lighting','camera','visibleParts'].map(k=>[k,required(row[k],k,path+'.'+k)]));
  return {...slot,purpose:slot.purpose||purpose,props,...body};
 });
}

function freeSkeleton(p,directions,prior){
 return directions.map((d,i)=>bindReferences(p,{id:prior?.[i]?.id||randomUUID(),outputKind:d.outputKind||(i<mainCountOf(p)?'main':'detail'),typeId:d.typeId||d.id||'',cateName:d.name,purpose:d.goal},i));
}
export function photographyTasksSignature(p,mode,directions){
 if(mode==='existing')return hash(tasksOf(p));
 if(p.planningMode==='free')return hash(directions.map((d,i)=>({outputKind:d.outputKind||(i<mainCountOf(p)?'main':'detail'),typeId:d.typeId||d.id,name:d.name,goal:d.goal})));
 return hash(tasksOf(p));
}
export function combinedPhotographyGuidance(batch){
 const {basis}=batch;
 return '以下规则只约束 photography 字段。只写场景、必要道具、光线、机位和商品可见部位。商品原图只确定商品本体，布景和用光采用已选视觉方向。商品事实、明确用途和用户要求优先。场景应体现本图目的与已选购买理由，保留有依据的饮品、人物或使用动作。道具限于来源支持且服务于本图目的的物件，不从原图沿用装饰，不默认添加白花、绿叶、餐巾、木桌或窗边柔光。其他拍摄字段不得夹带未列出的道具，文案只写入 lockedCopy。'+
 '\n以上拍摄边界适用于每项的 photography。role 填写该图表现目的，固定用途逐字沿用。photography 内填写 scene、props、lighting、camera、visibleParts，逐项说明使用场合的可见线索、光源和方向、机位以及商品可见部位。每项必要道具格式为 {"name":"名称","basis":["来源标识"]}，无必要道具填 []。根据同一安排撰写该项的 prompt 与 lockedCopy。'+
 '\n道具依据 basis 只能逐字复制下列对象的键名，不附加说明或原文。期望场景仅作搭配参考，服从用户明确要求及已选方向，不作为商品参数依据。道具可引用来源：'+JSON.stringify(basis.sources);
}
export function photographyPlanningGuidance(p){
 if(p.kind!=='sets'||!p.setsPhotography?.tasks?.length)return '';
 return '\n本轮固定任务与拍摄说明：'+JSON.stringify(p.setsPhotography.tasks)+
 '\n逐项沿用上述id作为taskId并原样返回；role和goal沿用该任务purpose，不重新分配任务，不改变场景、必要道具、光线来源与方向、机位或必须可见部位。已选视觉方向同时提供场景和用光，按各图目的落实；与上述拍摄说明冲突的旧场景、道具、用光和机位不继承。'+photographyPriority+'\n';
}
export function photographyExecutionFor(p,card){
 if(p.kind!=='sets')return null;
 const t=p.setsPhotography?.tasks?.find(t=>t.id===card.id);
 if(!t)return null;
 return {key:hash({basis:p.setsPhotography.basisKey,principles:p.setsPhotography.principles,task:t}),task:t};
}
export function photographyExecutionGuidance(entry,{locked=false}={}){
 if(!entry)return '';
 const t=entry.task;
 if(locked){
  const props=(t.props||[]).map(prop=>typeof prop==='string'?prop:prop.name);
  const details={表现目的:t.purpose,场景:t.scene,必要道具:props,光线来源与方向:t.lighting,相机高度与角度:t.camera,必须看见的商品部位:t.visibleParts};
  return '本图固定拍摄说明（覆盖旧单图提示词、旧整套指导及视觉方向中冲突的布景、道具、用光和机位，商品事实和用户明确要求优先，不加清单外道具）：'+JSON.stringify(details);
 }
 return photographyPriority+'\n本图固定拍摄说明：'+JSON.stringify({taskId:t.id,表现目的:t.purpose,场景:t.scene,必要道具:t.props,光线来源与方向:t.lighting,相机高度与角度:t.camera,必须看见的商品部位:t.visibleParts})+'。只执行本图，不继承其他任务的布景；必要道具为空时不自行填充装饰。';
}

export function createSetsPhotography({store,steps,find,getAssets,requestedDirections}){
 const active=new Set();
 const latest=id=>find('projects',id);
 const inspect=async p=>{const assets=getAssets(p);const basis=photographyBasis(p,await photographyImages(p,assets));const direction=directionPlanningInput(p);const basisKey=hash({basis,direction});
  const scene=briefScene(p.brief);
  if(scene)basis.sources['brief-scene']=scene;
  const selected=direction.selectedStyleDirection;
  if(selected&&!selected.needsReview){const scene=[selected.visualHook,selected.sceneComposition].filter(Boolean).join('；');if(scene)basis.sources['selected-scene']=scene;}
  return {basis,direction,basisKey,assets:assets.filter(a=>basis.images.some(i=>i.id===a.id))};};
 const consumed=(p,key)=>{const s=p.planningSteps?.[key];return s?.status==='succeeded'&&store.get('pointReservations',s.reservationId)?.status==='consumed';};
 const currentBasis=async(id,key)=>{const current=latest(id);if((await inspect(current)).basisKey!==key)fail('生成拍摄说明期间商品、购买理由、视觉方向或张数已变化，请重试。');return current;};
 async function tasks(req,p,mode){
  let current=latest(p.id);const ctx=await inspect(current);current=await currentBasis(p.id,ctx.basisKey);const directions=requestedDirections(current);
  const signature=photographyTasksSignature(current,mode,directions);
  const prior=current.setsPhotography;
  const saved=prior?.version===3&&prior.basisKey===ctx.basisKey?prior:{version:3,basisKey:ctx.basisKey};
  if(saved.tasks?.length&&(saved.planReservationId ? store.get('pointReservations',saved.planReservationId)?.status==='consumed' : consumed(current,'photographyTasks'))){
   const taskIdentity=t=>({id:t.id,purpose:t.purpose,outputKind:t.outputKind,typeId:t.typeId||'',cateName:t.cateName||'',referenceAssetIds:t.referenceAssetIds||[],skuIds:t.skuIds||[]});
   const matches=mode==='existing'?JSON.stringify(saved.tasks.map(taskIdentity))===JSON.stringify(tasksOf(current).map(taskIdentity)):
    current.planningMode==='free'?saved.assignment?.signature===signature:saved.tasks.length===countOf(current)&&(!current.cards?.length||JSON.stringify(saved.tasks.map(taskIdentity))===JSON.stringify(tasksOf(current).map(taskIdentity)));
   if(matches){
    const rows=saved.tasks.map(({id,purpose,scene,props,lighting,camera,visibleParts})=>({id,purpose,scene,props,lighting,camera,visibleParts}));
    parsePhotographyTasks({tasks:rows},saved.tasks,ctx.basis.sources);
    return current;
   }
  }
  let skeleton;
  if(saved.assignment?.signature===signature&&saved.assignment?.mode===mode)skeleton=saved.assignment.tasks;
  else if(mode==='existing')skeleton=tasksOf(current);
  else if(current.planningMode==='free')skeleton=freeSkeleton(current,directions,saved.assignment?.signature===signature?saved.tasks:null);
  else skeleton=Array.from({length:countOf(current)},(_,i)=>bindReferences(current,{id:randomUUID(),outputKind:i<mainCountOf(current)?'main':'detail',typeId:'',cateName:i<mainCountOf(current)?'独立主图':'独立详情页图',purpose:''},i));
  if(!skeleton.length||new Set(skeleton.map(t=>t.id)).size!==skeleton.length)fail('拍摄说明的任务标识无效。');
  const assignment={signature,mode,tasks:skeleton};
  store.put('projects',{...current,setsPhotography:{...saved,assignment,tasks:undefined}});
  current=latest(p.id);
  const result=await steps.text(req,current,'photographyTasks',photographyTasksPrompt(ctx.basis,ctx.direction,skeleton),ctx.assets,out=>parsePhotographyTasks(out,skeleton,ctx.basis.sources));
  current=await currentBasis(p.id,ctx.basisKey);
  if(photographyTasksSignature(current,mode,requestedDirections(current))!==signature)fail('生成拍摄说明期间任务已变化，请重试。');
  store.put('projects',{...current,setsPhotography:{...current.setsPhotography,assignment,tasks:result}});
  return latest(p.id);
 }
 async function run(req,p,mode){
  if(p.kind!=='sets')return p;
  if(active.has(p.id))fail('拍摄说明正在生成，请等待完成。');
  active.add(p.id);try{return await tasks(req,p,mode);}finally{active.delete(p.id);}
 }
 async function preparePlan(p){
  const {basis,basisKey}=await inspect(p);
  const directions=requestedDirections(p);
  const old=p.setsPhotography?.tasks||[];
  const slots=p.planningMode==='free'?freeSkeleton(p,directions,null):
   Array.from({length:countOf(p)},(_,i)=>{const main=i<mainCountOf(p);return bindReferences(p,{id:randomUUID(),outputKind:main?'main':'detail',typeId:'',cateName:main?'独立主图':'独立详情页图',purpose:''},i);});
  for(const [i,slot] of slots.entries()){
   const previous=old[i];
   if(previous?.id&&previous.outputKind===slot.outputKind&&previous.typeId===slot.typeId)slot.id=previous.id;
  }
  return {basis,basisKey,slots};
 }
 return {preparePlan,ensureTasks:(req,p,{mode='existing'}={})=>run(req,p,mode)};
}
