import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {confirmedSpecs} from './sets-copy.mjs';
import {selectedSetsStrategy} from './sets-strategy-selection.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fragment=value=>value===undefined?'[missing]':typeof value==='string'?value:JSON.stringify(value);
const fail=(message,field='$',value)=>{throw Object.assign(new Error(message),{status:409,code:'PHOTOGRAPHY_STRUCTURE_INVALID',validation:{field,fragment:fragment(value)}});};
const text=value=>typeof value==='string'?value.trim():'';
const required=(value,label,field=label)=>{if(!text(value)||value.length>2000)fail('拍摄说明缺少有效的'+label+'。',field,value);return value.trim();};
const principleFields=['purpose','scenes','props','lighting','camera','visibleParts'];
const generationBoundary='生成边界（全套原则及逐张六项同样适用）：只安排场景、非必要装饰道具的取舍、光线来源与方向、相机高度与角度，并说明必须可见的商品本体部位。正文不得描述、重述或改写酒液、气泡、空杯/盛酒状态、手持姿势、人物出入画、人物动作、文案及香烟规则；不得要求去酒、空杯、改握法、托底座或新增人物动作，即使声称沿用原要求也不输出这些内容。已固定purpose必须逐字照抄，但其他字段不扩写其中的动作。不要把禁止装饰道具扩展成禁止饮品或人物。光线根据任务具体安排，自然光与人工光均可；不默认窗边柔光不等于只能柔化人工光、只能棚拍或禁止自然光。props为空时，scene、lighting、camera、visibleParts均不得夹带未列出的装饰物；不以白花、绿叶、餐巾、通用木质餐桌等无依据布景兜底。只输出约定字段，不输出任何额外指令字段。';
function exactFields(row,allowed,path){
 if(!row||typeof row!=='object'||Array.isArray(row))fail('拍摄说明字段必须是对象。',path,row);
 for(const key of Object.keys(row))if(!allowed.includes(key))fail('拍摄说明包含越界或未知字段。',path+'.'+key,row[key]);
}
// Evidence identifiers are structural references, not a prose similarity test.
function supportsProp(sources,id){
 return typeof id==='string'&&Object.hasOwn(sources,id);
}

const tasksOf=p=>(p.cards||[]).map(c=>({id:c.id,outputKind:c.outputKind||'main',typeId:c.typeId||'',cateName:c.cateName||'',purpose:c.goal||c.role||c.title,referenceAssetIds:c.referenceAssetIds||[],skuIds:c.skuIds||[]}));
const countOf=p=>p.mainCount!==undefined?Number(p.mainCount)+Number(p.detailCount):Number(p.count)||p.cards?.length||1;
const mainCountOf=p=>p.mainCount===undefined?countOf(p):Number(p.mainCount);
const bindReferences=(p,slot,i)=>{
 const skuIds=p.multiSku?(slot.skuIds?.length?slot.skuIds:i===0?(p.skus||[]).map(s=>s.id):[p.skus?.[(i-1)%(p.skus?.length||1)]?.id].filter(Boolean)):[];
 const referenceAssetIds=p.multiSku?[...new Set((p.skus||[]).filter(s=>skuIds.includes(s.id)).flatMap(s=>s.assetIds))]:slot.referenceAssetIds?.length?slot.referenceAssetIds:p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec');
 return {...slot,skuIds,referenceAssetIds};
};
const evidenceRules=generationBoundary+'只依据商品参考图中的商品本体、已确认事实、用户明确要求、已确认购买理由和本张任务。商品图用于识别商品本身，不继承原图背景、道具、布景、光源或机位。不得从视觉方向、旧单图prompt、旧description或整套指导反推拍摄安排。这些资料不会作为输入。不得把白花、窗边柔光、通用木质餐桌、绿叶、餐巾等作为无依据默认或兜底；场景必须服务任务和购买理由，没有依据的装饰道具不加，道具允许为空。主图即使有使用环境，也必须以商品为主体，不能变成氛围图。商品事实、用户明确要求和既有玻璃还原规则继续有效；本步骤不改变酒液、气泡、手持、人物、文案或香烟的既有规则，不输出上图文案，不新增使用动作。不做品类知识库，不套固定五屏模板，不分配没有材料依据的对比、赠品、工艺或性能证明任务。';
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
export function photographyPrinciplesPrompt(basis){
 return '为普通电商套图生成全套拍摄原则，尚未确定逐张任务时不得分配逐张任务或提前写逐张六项。'+evidenceRules+
 '\n只确定整套可用场景及其任务依据、必要道具的准入边界、光线来源与方向和适用范围、相机高度角度范围及商品必须可见的部位。不是视觉风格，不输出配色、字体、广告文案或三套方向。不同任务可以在这些原则范围内选具体安排。\n资料：'+JSON.stringify(basis)+
 '\n只返回 JSON {principles:{purpose:"整套表现目的",scenes:"有依据的场景范围及适用任务",props:"必要道具的准入依据；无必要则不用",lighting:"具体来源、方向和适用范围，不设默认窗光",camera:"相机高度、角度范围与适用任务",visibleParts:"不可遮挡或变形的商品部位"}}。';
}
export function parsePhotographyPrinciples(out){
 exactFields(out,['principles'],'$');
 const row=out.principles;exactFields(row,principleFields,'principles');
 return Object.fromEntries(principleFields.map(k=>[k,required(row[k],k,'principles.'+k)]));
}
export function photographyTasksPrompt(basis,principles,skeleton){
 return '为普通电商套图一次完成任务分配和逐张六项拍摄说明。'+evidenceRules+
 '\n任务id和主图/详情归属已由程序固定，逐项原样返回，不能增删、合并、排序或替换。purpose已填写时必须原样沿用，不重新分配；purpose为空时，先按当前事实、购买理由和实际张数确定本张表现什么，再为该任务写六项。任务分配本身只定表现目的，不写场景、用光或文案。不得套固定五屏职责，不凑没有依据的对比、赠品或工艺。每项拍摄说明必须继承全套原则，不能从后续视觉方向取用光。props只列完成本张任务不可缺少的道具，每项附本资料sources中支持该道具用途的来源标识；商品图背景里的物件不是道具依据。没有必要道具返回空数组。\n资料：'+JSON.stringify(basis)+'\n全套拍摄原则：'+JSON.stringify(principles)+'\n固定任务槽位：'+JSON.stringify(skeleton)+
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
   for(const [k,id]of prop.basis.entries())if(!supportsProp(sources,id))fail('必要道具缺少本轮材料依据。',propPath+'.basis['+k+']',id);
   return {name:required(prop.name,'道具名称',propPath+'.name'),basis:[...new Set(prop.basis)]};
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
export function photographyVisualGuidance(p){
 if(p.kind!=='sets'||!p.setsPhotography?.principles)return '';
 return '\n全套拍摄原则（已保存、必须继承）：'+JSON.stringify(p.setsPhotography.principles)+
 '。三套视觉方向只能探索色彩、字体和表达气质；lighting和sceneComposition字段只解释如何遵守这份原则，不能另造场景、道具、光线方向和机位；不能让拍摄原则反向继承视觉方向。主图以商品为主体，不默认白花、窗边柔光或木质餐桌棚拍。\n';
}
export function photographyPlanningGuidance(p){
 if(p.kind!=='sets'||!p.setsPhotography?.tasks?.length)return '';
 return '\n本轮固定任务与拍摄说明：'+JSON.stringify(p.setsPhotography.tasks)+
 '\n逐项沿用上述id作为taskId并原样返回；role和goal沿用该任务purpose，不重新分配任务，不改变场景、必要道具、光线来源与方向、机位或必须可见部位。已选视觉方向仅提供色彩、字体和表达气质；与上述拍摄说明冲突的旧场景、道具、用光和机位不继承。'+photographyPriority+'\n';
}
export function photographyExecutionFor(p,card){
 if(p.kind!=='sets')return null;
 const t=p.setsPhotography?.tasks?.find(t=>t.id===card.id);
 if(!t)return null;
 return {key:hash({basis:p.setsPhotography.basisKey,principles:p.setsPhotography.principles,task:t}),task:t};
}
export function photographyExecutionGuidance(entry){
 if(!entry)return '';
 const t=entry.task;
 return photographyPriority+'\n本图固定拍摄说明：'+JSON.stringify({taskId:t.id,表现目的:t.purpose,场景:t.scene,必要道具:t.props,光线来源与方向:t.lighting,相机高度与角度:t.camera,必须看见的商品部位:t.visibleParts})+'。只执行本图，不继承其他任务的布景；必要道具为空时不自行填充装饰。';
}

export function createSetsPhotography({store,steps,find,getAssets,requestedDirections}){
 const active=new Set();
 const latest=id=>find('projects',id);
 const inspect=async p=>{const assets=getAssets(p);const basis=photographyBasis(p,await photographyImages(p,assets));return {basis,basisKey:hash(basis),assets:assets.filter(a=>basis.images.some(i=>i.id===a.id))};};
 const consumed=(p,key)=>{const s=p.planningSteps?.[key];return s?.status==='succeeded'&&store.get('pointReservations',s.reservationId)?.status==='consumed';};
 const currentBasis=async(id,key)=>{const current=latest(id);if((await inspect(current)).basisKey!==key)fail('生成拍摄说明期间商品、购买理由或张数已变化，请重试。');return current;};
 async function principles(req,p){
  const ctx=await inspect(p);let current=latest(p.id);
  if(current.setsPhotography?.version===2&&current.setsPhotography.basisKey===ctx.basisKey&&current.setsPhotography.principles&&consumed(current,'photographyPrinciples')){
   parsePhotographyPrinciples({principles:current.setsPhotography.principles});
   return {project:current,...ctx};
  }
  const result=await steps.text(req,p,'photographyPrinciples',photographyPrinciplesPrompt(ctx.basis),ctx.assets,parsePhotographyPrinciples);
  current=await currentBasis(p.id,ctx.basisKey);
  const entry={version:2,basisKey:ctx.basisKey,principles:result};
  store.put('projects',{...current,setsPhotography:entry});
  return {project:latest(p.id),...ctx};
 }
 async function tasks(req,p,mode){
  const ctx=await principles(req,p);let current=ctx.project;const directions=requestedDirections(current);
  const signature=photographyTasksSignature(current,mode,directions);
  let saved=current.setsPhotography;
  if(saved.tasks?.length&&consumed(current,'photographyTasks')){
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
  const result=await steps.text(req,current,'photographyTasks',photographyTasksPrompt(ctx.basis,saved.principles,skeleton),ctx.assets,out=>parsePhotographyTasks(out,skeleton,ctx.basis.sources));
  current=await currentBasis(p.id,ctx.basisKey);
  if(photographyTasksSignature(current,mode,requestedDirections(current))!==signature)fail('生成拍摄说明期间任务已变化，请重试。');
  store.put('projects',{...current,setsPhotography:{...current.setsPhotography,assignment,tasks:result}});
  return latest(p.id);
 }
 async function run(req,p,mode){
  if(p.kind!=='sets')return p;
  if(active.has(p.id))fail('拍摄说明正在生成，请等待完成。');
  active.add(p.id);try{return mode==='principles'?(await principles(req,p)).project:await tasks(req,p,mode);}finally{active.delete(p.id);}
 }
 return {ensurePrinciples:(req,p)=>run(req,p,'principles'),ensureTasks:(req,p,{mode='existing'}={})=>run(req,p,mode)};
}
