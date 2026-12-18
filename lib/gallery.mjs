import {typographyGuidance,activeTypography} from './sets-typography.mjs';
import {consumerCopyGuidance,planningSources,setsCardFields,cleanCardPrompt,assertSetsCopyReady} from './sets-copy.mjs';
import {audienceOutputGuidance,containsPurchaseAudienceLabel} from './purchase-audience-input.mjs';
import {planningBriefWithoutAudience,planningAudienceGuidance} from './sets-planning-audience.mjs';
import {directionPlanningInput,directionPlanningRules,selectedDirection,selectedSetsScene} from '../public/visual-directions.js';
import {marketCommerceUrl} from './research-market.mjs';
import {compileImageExecution} from './image-execution.mjs';
import {setsRenderingGuidance,glassRenderingGuidance,glassDetailGuidance,isDrinkware} from './glass-rendering.mjs';
import {photographyPlanningGuidance,combinedPhotographyGuidance,parsePhotographyTasks} from './sets-photography.mjs';
import {commerceUrl} from './commerce-references.mjs';
import {dimensionCopyGuidance} from './dimension-copy.mjs';
import {buildInformationPlan} from './information-plan.mjs';
import {strategyPlanningPrompt,normalizeCreativeStrategy,strategyHandoff} from './creative-strategy.mjs';
import {planningStrategyHandoff,userPlanningTheme} from './sets-planning-strategy.mjs';
import {planningBriefWithoutDuplicateName,planningVisualInput} from './sets-planning-reference.mjs';
import {multiSku,skuFields,taskSkuIds,requireSkuCoverage,skuPlanning,skuExecution} from './sku.mjs';
import {aplusModules,defaultAplusIds,aplusPlanningGuidance,aplusGenerationGuidance} from './aplus.mjs';
import {randomUUID} from 'node:crypto';
import {newPlanSource} from './copy-provenance.mjs';
import {platformGuidance} from './platform.mjs';
import {capacityCopyGuidance} from './capacity-copy.mjs';
import {explorationGuidance} from './exploration.mjs';
import {localizeTaskReferences,productFidelityGuidance,separatePlanningReferences,setsProductOnlyGuidance} from './task-references.mjs';
import {propPlatformGuidance} from './prop-platform-guidance.mjs';
import {visualCoherenceGuidance,setsShotGuidance} from './visual-coherence.mjs';
import {commercePlanningGuidance} from './commerce-planning.mjs';
export const directions=[
  {id:'white',name:'白底商品图',goal:'纯白背景、主体完整居中，保持真实外形与颜色。'},
  {id:'poster',name:'营销主图海报',goal:'围绕商品可见特色形成一个有吸引力的视觉主题，让配色、布光和构图服务主题，文字辅助表达。'},
  {id:'benefit',name:'核心卖点图',goal:'围绕已提供的一个卖点组织画面，不编造工艺与性能。'},
  {id:'scene',name:'生活场景图',goal:'用合理场景展示商品使用关系，场景是创意建议而非商品事实。'},
  {id:'hand',name:'手持展示图',goal:'展示自然握持关系，不凭手持图宣称重量、尺寸或握感。'},
  {id:'angles',name:'产品多角度',goal:'补充可见外形与结构，不创造未知背面和内部结构。'},
  {id:'detail',name:'细节展示图',goal:'结合商品全貌与可见局部说明细节，按信息需要选择放大方式，不推断工艺、接缝和涂层。'},
  {id:'specs',name:'规格信息图',goal:'只排版用户明确给出的参数、数值和单位，缺失项不展示。'}
];
export const outputTypes=[
 ...[
  ['white','产品白底图','纯白背景，突出商品本体，保持真实外形与颜色。'],
  ['amazon','亚马逊主图','按亚马逊目标站点组织商品主图，具体要求以用户提供的平台规范为准。'],
  ['detail-main','细节特写','聚焦参考图中可辨认的局部与质感，按需要保留商品识别线索，不创造未知工艺或内部结构。'],
  ['angles','产品多角度','多视角展示外观结构，不创造未知背面或内部细节。'],
  ['poster','营销主图海报','围绕商品可见特色形成视觉主题，用配色、布光和构图吸引注意，文字辅助，不默认生活场景摆拍。'],
  ['promotion-main','大促营销主图','突出用户明确提供的价格利益与限时氛围，不虚构价格、折扣或活动。'],
  ['platform-benefit-main','平台权益主图','展示用户确认的平台权益，不编造补贴、优惠券或流量承诺。'],
  ['scene','场景主图','以合理场景表达使用需求，保持商品形态与比例。'],
  ['benefit','卖点主图','以可见部位、合理使用关系或图解解释一个有依据的购买理由，不只更换口号，不夸大性能。'],
  ['model','模特试穿主图','用自然真人穿搭展示款式与比例，保留商品版型、颜色与细节。'],
  ['hand','手持展示主图','手持呈现商品质感，不凭手持图宣称重量、尺寸或握感。'],
  ['accessory-main','配饰佩戴主图','以自然真人佩戴展示配饰效果，保持外观、尺寸关系与细节。']
 ].map(([id,name,goal])=>({id,name,goal,outputKind:'main'})),
 ...directions.filter(d=>['detail','specs'].includes(d.id)).map(d=>({...d,outputKind:'detail',group:'conversion',name:d.id==='detail'?'细节工艺图':'规格参数图'})),
 {id:'promotion',name:'活动海报',goal:'突出用户明确提供的促销信息，用于投放；不虚构折扣、价格或活动。',outputKind:'main',group:'marketing'},
 {id:'hero-detail',name:'首屏视觉图',goal:'首屏吸睛，突出商品与核心主题，提升浏览兴趣。',outputKind:'detail',group:'conversion'},
 {id:'benefit-detail',name:'核心卖点图',goal:'一句话卖点与图形强化，只表达已提供的商品优势。',outputKind:'detail',group:'conversion'},
 {id:'scene-detail',name:'产品场景展示图',goal:'通过合理使用场景带入需求，场景仅为创意表达。',outputKind:'detail',group:'conversion'},
 {id:'usage-detail',name:'操作步骤演示图',goal:'步骤指引，轻松上手；只根据已提供的方法，不猜测操作及注意事项。',outputKind:'detail',group:'conversion'},
 ...[
  ['endorsement-detail','产品代言互动','人物代言与互动引导购买；代言人身份、授权及评价须由用户提供，不虚构名人代言。'],
  ['pain-detail','客户痛点展示','指出使用痛点并结合已确认的商品特点说明解决方式，不夸大效果。'],
  ['tryon-detail','试穿试戴场景','展示上身或上手的试穿试戴效果，保持商品结构与比例。'],
  ['comparison-detail','使用对比图','按用户提供的依据展示使用前后或竞品对比，不编造效果、数据或贬低竞品。'],
  ['packaging-detail','包装展示图','展示实际包装与随附内容，只使用已提供的包装样式、尺寸与参数。'],
  ['installation-detail','运输安装','说明运输包装与安装步骤，仅呈现用户确认的信息。'],
  ['design-detail','产品设计图','突出可见结构巧思与设计亮点，不编造内部结构或设计专利。'],
  ['interaction-detail','真人场景互动图','用真实自然的人物互动表达用户定位，保持商品形态与使用关系。'],
  ['inuse-detail','真实使用状态图','以自然使用状态营造沉浸感，不伪造实际用户证言。'],
  ['multiscene-detail','多场景展示图','展示多个合理使用场景，拓宽想象，保持商品一致。'],
  ['fashion-single-detail','服装单场景试穿图','单场景展示服装上身效果，保留版型、颜色与面料细节。'],
  ['fashion-multi-detail','服装多场景试穿图','多场景组合展示服装，保持款式、版型与颜色一致。'],
  ['accessory-single-detail','服饰穿戴图','单场景展示服饰穿戴与细节，不改变商品结构。'],
  ['accessory-multi-detail','服饰佩戴多场景','多角度、多场景组合展示服饰，保持比例与外观一致。'],
  ['material-detail','成分材质解析图','拆解用户确认的成分与材质，建立品质认知，不推测配方或含量。'],
  ['principle-detail','功能原理解析图','用图解说明已提供的功能与原理，不虚构内部结构、性能或作用机制。'],
  ['demo-detail','真人使用示范图','真人演示已确认的使用方法，动作清晰，保持商品形态。'],
  ['gifts-detail','赠品礼遇清单图','展示用户明确提供的赠品及礼遇，不自行添加赠品或价值承诺。'],
  ['faq-detail','高频问题 FAQ 图','集中解答用户提供的问题，答案基于已确认信息，不猜测售后或商品承诺。']
 ].map(([id,name,goal])=>({id,name,goal,outputKind:'detail',group:'conversion'})),
 ...[
  ['reviews-detail','真实好评口碑图','展示用户提供的真实评价与口碑，不虚构买家、订单、评分或证言。'],
  ['certification-detail','权威资质认证图','仅展示用户提供且适用于该商品的认证、报告或证书，不生成虚假认证标志。'],
  ['inspection-detail','质检检测报告图','排版用户提供的真实检测报告与结果，不伪造机构、报告编号或检测结论。'],
  ['factory-detail','工厂实力实拍图','基于用户上传的真实工厂素材展示生产实力，不把生成场景标作实拍。'],
  ['process-detail','生产工艺流程图','展示用户确认的生产流程与工艺，不猜测设备、产能或制造过程。'],
  ['aftersales-detail','售后保障服务图','清晰说明用户明确提供的质保、退换和服务条款，不添加承诺。'],
  ['shipping-detail','物流发货说明图','展示用户确认的发货时间、配送与包装信息，不虚构时效或免运费。']
 ].map(([id,name,goal])=>({id,name,goal,outputKind:'detail',group:'trust'})),
 {id:'buyer-show',name:'通用买家秀',goal:'呈现自然生活化的商品使用氛围；AI生成素材不得伪装成真实买家评价或证言。',outputKind:'main',group:'marketing'}
];
function normalizeFreeTypes(items){
 if(!Array.isArray(items)||items.length>25)invalid('自由组合最多添加 25 种出图类型。');
 const result=items.map(c=>{if(!c||typeof c!=='object')invalid('出图类型数据无效。');const known=[...outputTypes,...aplusModules].find(t=>t.id===c.typeId);if(!known&&c.typeId!=='custom')invalid('出图类型不存在，请重新选择。');const name=known?.name||cut(c.name,120).trim();if(!name)invalid('请填写自定义方向标题。');return {id:cut(c.id,60)||randomUUID(),typeId:known?.id||'custom',name,goal:known?.goal||cut(c.goal,1500),outputKind:known?.outputKind||(c.outputKind==='detail'?'detail':'main'),count:int(c.count,1,10,1)};});
 if(new Set(result.map(c=>c.id)).size!==result.length)invalid('出图类型标识重复。');if(result.reduce((n,c)=>n+c.count,0)>25)invalid('自由组合单次最多策划 25 张。');return result;
}
export const categoryTemplates=[{id:'glassware',name:'杯具 / 餐桌',directions:['poster','benefit','scene','hand','angles']},{id:'daily',name:'日用 / 家居',directions:['white','scene','benefit','detail','specs']},{id:'brand',name:'品牌展示',directions:['poster','white','detail','scene']}];
const cut=(v,n=12000)=>String(v??'').slice(0,n);
const int=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Math.trunc(Number(v)))):fallback;
const invalid=m=>{throw Object.assign(new Error(m),{status:400});};
export function galleryFields(b,prev={},config){
  const regular=(b.kind||prev.kind)==='sets';
  const checks=regular?{researchEnabled:false}:{};
  for(const key of regular?['visualReviewEnabled']:['researchEnabled','visualReviewEnabled']){if(b[key]!==undefined&&typeof b[key]!=='boolean')invalid('检查选项必须为开关值。');checks[key]=b[key]??prev[key]??true;}
  const researchLinks=regular?'':String(b.researchLinks??prev.researchLinks??'').trim();
  const links=researchLinks.split(/\s+/).filter(Boolean);if((b.kind||prev.kind)==='setsLab'&&links.some(url=>!marketCommerceUrl(url,{market:b.market??prev.market})))invalid('参考链接不属于当前目标市场允许的电商站点。');if(links.length>3||researchLinks.length>3000||links.some(url=>!commerceUrl(url)))invalid('参考链接最多3个，请填写支持的电商商品或类目页HTTPS地址。');
  const assetIds=b.assetIds||prev.assetIds||[];
  const purpose={};for(const k of assetIds)purpose[k]=b.assetPurposes?.[k]==='spec'?'spec':'product';
  const isAplus=(b.kind||prev.kind)==='aplus';
  const planningMode=isAplus?'free':['smart','free','category'].includes(b.planningMode)?b.planningMode:prev.planningMode||'smart';
  const executionMode=['confirm','auto','quick'].includes(b.executionMode)?b.executionMode:prev.executionMode||'confirm';
  if(executionMode==='quick'&&planningMode!=='free')invalid('极速出图仅适用于自由组合。');
  const source=b.directionCounts||prev.directionCounts||{poster:1,benefit:1,scene:1,hand:1,angles:1};
  const directionCounts=Object.fromEntries(directions.map(d=>[d.id,int(source[d.id]??0,0,10,0)]));
  const categoryTemplate=categoryTemplates.some(t=>t.id===b.categoryTemplate)?b.categoryTemplate:prev.categoryTemplate||'glassware';
  let freeTypes=b.freeTypes!==undefined?normalizeFreeTypes(b.freeTypes):prev.freeTypes;
  if(isAplus){freeTypes??=aplusModules.filter(m=>defaultAplusIds.includes(m.id)).map(m=>({...m,id:randomUUID(),typeId:m.id,count:1}));if(freeTypes.some(t=>t.typeId!=='custom'&&!aplusModules.some(m=>m.id===t.typeId)))invalid('A+ 详情页请选择详情页专用模块。');freeTypes=freeTypes.map(t=>({...t,outputKind:'detail'}));}
  const outputs={};
  if(b.mainCount!==undefined||prev.mainCount!==undefined){outputs.mainCount=int(b.mainCount??prev.mainCount,0,25,1);outputs.detailCount=int(b.detailCount??prev.detailCount,0,25,3);if(planningMode!=='free'&&(b.kind||prev.kind||'sets')==='sets'){if(outputs.mainCount===0&&outputs.detailCount===0)outputs.mainCount=1;outputs.detailCount=Math.max(3,outputs.detailCount);}if((outputs.mainCount+outputs.detailCount<1&&!(planningMode==='free'&&freeTypes))||outputs.mainCount+outputs.detailCount>25)invalid('主图与详情页总数需为 1–25 张。');}
  if(planningMode==='free'&&freeTypes){outputs.mainCount=freeTypes.filter(t=>t.outputKind==='main').reduce((n,t)=>n+t.count,0);outputs.detailCount=freeTypes.filter(t=>t.outputKind==='detail').reduce((n,t)=>n+t.count,0);}
  return {researchLinks:links.join("\n"),...checks,...skuFields(b,prev),...(isAplus?{aplusSupplement:cut(b.aplusSupplement??prev.aplusSupplement,6000)}:{}),...(freeTypes!==undefined?{freeTypes}:{}),...outputs,resolution:['1K','2K','4K'].includes(b.resolution)?b.resolution:prev.resolution||'1K',mainRatio:config.ratios.includes(b.mainRatio)?b.mainRatio:prev.mainRatio||b.ratio||'1:1',detailRatio:config.ratios.includes(b.detailRatio)?b.detailRatio:prev.detailRatio||(isAplus?'1:1':'3:4'),assetPurposes:purpose,planningMode,executionMode,directionCounts,categoryTemplate,globalVisualDirection:cut(b.globalVisualDirection??prev.globalVisualDirection,6000),globalImageModel:cut(b.globalImageModel??prev.globalImageModel,200)};
}
export function productAssetIds(p){return p.assetIds.filter(k=>p.assetPurposes?.[k]!=='spec');}
export function reconcileRemovedReferences(b,previous){
 const removed=new Set((previous.assetIds||[]).filter(id=>!(b.assetIds||[]).includes(id)));
 // Also repair old broken drafts only when the dangling reference belonged to
 // this same persisted task. Unknown newly supplied references still fail.
 const cards=(b.cards||[]).map(c=>{
  const old=previous.cards?.find(v=>v.id===c.id);
  const obsolete=id=>removed.has(id)||(!(b.assetIds||[]).includes(id)&&old?.referenceAssetIds?.includes(id));
  if(!c.referenceAssetIds?.some(obsolete))return c;
  return {...c,referenceAssetIds:c.referenceAssetIds.filter(id=>!obsolete(id)),referenceNeedsReview:true,...(b.multiSku?{skuBindingChanged:true,skuNeedsRewrite:true}:{})};
 });
 return {...b,cards};
}
function skuReferences(p,ids){
 return [...new Set((p.skus||[]).filter(s=>ids.includes(s.id)).flatMap(s=>s.assetIds))];
}
function pausedSkuConflict(p,c){
 const ids=c.pausedSkuIds;
 return !multiSku(p)&&Array.isArray(ids)&&(c.skuNeedsRewrite||c.skuBindingChanged||!ids.length||ids.some(id=>!p.skus?.some(s=>s.id===id))||
   JSON.stringify(skuReferences(p,ids))!==JSON.stringify(c.referenceAssetIds));
}
export function normalizeTask(c,i,p,config){
  const ratio=config.ratios.includes(c.imgRatio||c.ratio)?c.imgRatio||c.ratio:p.ratio;
  const size=c.size||config.sizes[ratio];
  if(!Object.values(config.sizes).includes(size))invalid('任务尺寸不受当前适配器支持。');
  const pool=productAssetIds(p);
  let references;
  if(Array.isArray(c.referenceAssetIds))references=[...new Set(c.referenceAssetIds)];
  else if(Array.isArray(c.referenceImageNumbers)&&c.referenceImageNumbers.length)references=c.referenceImageNumbers.map(n=>p.assetIds[Number(n)-1]);
  else references=pool;
  const active=multiSku(p);
  // Keep selections separate from active SKU IDs so paused cards do not supply SKU facts.
  const paused=p.kind==='sets'&&Array.isArray(c.pausedSkuIds)?c.pausedSkuIds:null;
  const saved=paused??(p.skus?.length&&c.skuIds?.length?c.skuIds:null);
  const skuIds=taskSkuIds(active&&paused?{...c,skuIds:paused.filter(id=>p.skus?.some(s=>s.id===id))}:c,i,p);
  const originalRefs=references;
  if(active)references=skuReferences(p,skuIds);
  const changed=active&&paused&&(paused.length!==skuIds.length||JSON.stringify(originalRefs)!==JSON.stringify(references));
  if(references.some(k=>!pool.includes(k)))invalid('任务参考图只能使用本企划的商品图，参数图不能作为生图参考。');
  const pausedSkuIds=!active&&p.kind==='sets'&&Array.isArray(saved)?[...new Set(saved.filter(id=>typeof id==='string'))].slice(0,6):null;
  const planned=Array.isArray(c.planSkuIds)?c.planSkuIds:[...(pausedSkuIds||skuIds)];
  const bindingChanged=c.skuBindingChanged===true||!!changed;
  const needsRewrite=(active||!!pausedSkuIds)&&(bindingChanged||c.skuNeedsRewrite===true||
    JSON.stringify([...planned].sort())!==JSON.stringify([...(pausedSkuIds||skuIds)].sort())||/【当前展示 SKU】/.test(c.prompt||''));
  const task={...(pausedSkuIds?{pausedSkuIds}:{}),typeId:outputTypes.some(t=>t.id===c.typeId)||c.typeId==='custom'?c.typeId:'',referenceNeedsReview:c.referenceNeedsReview===true,referenceNumbering:c.referenceNumbering==='local'?'local':'global',skuBindingChanged:bindingChanged,planSkuIds:planned,skuNeedsRewrite:needsRewrite,skuIds,id:cut(c.id,60)||randomUUID(),index:i,title:cut(c.title||c.name,120)||`任务 ${i+1}`,name:cut(c.title||c.name,120)||`任务 ${i+1}`,description:cut(c.description||c.role,1500),role:cut(c.role||c.description,1500),cateName:cut(c.cateName,100)||'自定义方向',directionInstanceId:cut(c.directionInstanceId,100)||randomUUID(),outputKind:c.outputKind==='detail'?'detail':'main',prompt:cut(c.prompt,10000),imgRatio:ratio,imgNum:int(c.imgNum??1,1,10,1),size,model:cut(c.model??p.globalImageModel,200),quality:['sets','clothing'].includes(p.kind)?'high':config.qualities.includes(c.quality)?c.quality:p.quality,referenceAssetIds:references,referenceImageNumbers:references.map(k=>p.assetIds.indexOf(k)+1),selected:c.selected!==false,taskSource:['ai','quick','demo'].includes(c.taskSource)?c.taskSource:'manual'};
  return p.kind==='sets'?{...task,informationPlan:buildInformationPlan(p,task),...setsCardFields({...task,...c},p)}:task;
}
export function requestedDirections(p){
  const total=p.kind==='single'?1:p.mainCount!==undefined?p.mainCount+p.detailCount:p.count;
  if(p.planningMode==='free'&&p.freeTypes!==undefined)return normalizeFreeTypes(p.freeTypes).flatMap(t=>Array.from({length:t.count},()=>({...t,id:t.typeId})));
  if(p.planningMode==='free'){const list=directions.flatMap(d=>Array.from({length:p.directionCounts?.[d.id]||0},()=>d));if(p.mainCount!==undefined&&list.length!==total)invalid('自由组合的方向总数需与主图、详情页数量之和一致。');return list;}
  if(p.planningMode==='category'){const tpl=categoryTemplates.find(t=>t.id===p.categoryTemplate)||categoryTemplates[0];const list=tpl.directions.map(k=>directions.find(d=>d.id===k));return p.mainCount!==undefined?Array.from({length:total},(_,i)=>list[i%list.length]):list;}
  return Array.from({length:total},(_,i)=>directions[(i+1)%directions.length]);
}
function plannedTask(c,i,p,config){
  if(p.mainCount===undefined)return normalizeTask(c,i,p,config);
  const selected=p.planningMode==='free'&&p.freeTypes!==undefined?requestedDirections(p)[i]:null;
  const outputKind=selected?.outputKind||(i<p.mainCount?'main':'detail'),imgRatio=outputKind==='main'?p.mainRatio:p.detailRatio;
  const suffix=p.resolution==='1K'?'':'-'+p.resolution;
  const task=normalizeTask({...c,...(selected?{cateName:selected.name,typeId:selected.typeId}:{}),outputKind,imgRatio,size:config.sizes[imgRatio+suffix],imgNum:1,model:p.globalImageModel||''},i,p,config);
  return {...task,informationPlan:buildInformationPlan(p,task)};
}
export function materialRenderingGuidance(p){
  return p.kind==='sets'?setsRenderingGuidance(p,undefined,{planning:true}):glassRenderingGuidance(p);
}
export function imageRoleGuidance(c){
  // Explicit type outranks incidental words in a title or purpose.
  const role=c.cateName||[c.title,c.name,c.description,c.role].join(' ');
  if(c.typeId==='custom'||/自定义/.test(c.cateName||''))return '本图按自定义方向及具体策划要求执行，不按标题中的关键词强行套用营销、细节或场景模板；已确认的构图与用户明确要求优先。';
  if(/营销|海报|首屏/.test(role))return '本图负责建立第一眼视觉主题：通过方案中的配色、布光、商品与环境关系和构图吸引注意，商品清晰突出，标题辅助表达；按已确认方案执行，不因平台偏好套成生活分享封面，不临时添加装饰或改变商品姿态。';
  if(/卖点/.test(role))return '本图负责解释一个有依据的购买理由：按已确认方案展示可见部位、合理使用关系或图解证据，让画面支持文案；不把卖点图等同于局部特写，不靠换口号重复营销图。';
  if(/规格|参数|尺寸/.test(role))return '本图负责准确说明参数：仅展示用户明确提供的数值、单位及材质，标注线对准对应部位；文字清楚，商品完整，避免装饰遮挡参数。';
  if(/细节|纹理|特写|材质/.test(role))return '本图负责用可见证据解释细节：先确定要说明的部位及其与商品整体的关系。常规细节展示优先让完整商品成为视觉主体，以少量局部放大或近景辅助；商品轮廓和关键结构清楚可辨，不能缩成角落定位小图。明确选择“细节特写”或用户指定纯微距时，可让局部成为主体，放大程度以参考清晰度为限。具体构图按已确认方案执行，不强制圆形放大框、引线、固定数量或固定占比，不生成看不见的内部结构。';
  if(/场景|生活|餐桌|使用/.test(role))return '本图负责解释使用关系：通过合理的商品与餐具、环境或人物互动建立使用场景，不只换背景继续单杯摆拍；不虚构用法或功能。没有饮品资料或已要求空杯时保持空杯，以餐桌搭配表达场景，不遮挡主要商品特征。';
  return '根据本任务目的选择景别、主体位置和留白。主图优先完整清晰的商品和一个视觉焦点，标题简短；白底图、自定义方向和用户明确构图要求优先。';
}
export function copyGuidance(p){
  return p.language==='无文案'?'无文案要求（优先于上述标题、排版及参数标注建议）：仅生成纯图片，不添加标题、卖点文案、参数文字、尺寸标注、表格、装饰字母或水印。通过构图、场景和细节表达信息；保留参考商品本身真实存在的品牌标识和包装文字，不新增或改写。策划中的任务名称仅用于界面识别，不绘制到图片中。':'';
}
export function creativeDirectionGuidance(p){
 if(p.kind==='sets'){
  const scene=selectedSetsScene(p);
  return '用户明确要求优先。选中的视觉方向定义整套拍摄场景与整体调性，逐图在同一个拍摄场景内选择不同取景、商品状态、光线和版式。保持商品本色与外形。'+
   (scene?'整套共用拍摄场景：'+scene:'旧方向如只有抽象氛围，结合方向和商品资料确定一个具体场景。未选方向时，以商品和购买动机确定一个具体场景。')+
   '待核对的方向仅作参考。';
 }
 if(p.kind==='setsLab'&&selectedDirection(p))return directionPlanningRules;
 if(!p.style?.trim())return '未指定视觉偏好：根据商品图片、明确卖点、人群与平台，在本次套图策划中自行提出传播主题与视觉体系，不要求先进行视觉分析。未选择的视觉推荐不作为约束。全套以商品外观、协调配色关系和字体体系保持联系；每张按独立沟通目的安排场景、景别、主体位置和信息层级，避免统一成同一背景、同一台面和同一光线。资料少时通过创意表达丰富画面，不虚构商品事实。';
 const aiDirection=p.styleDirections?.some(d=>d.id===p.selectedStyleDirectionId);
 return `视觉方向的使用边界：${aiDirection?'用户选择的是 AI 推荐的创意母题，不是固定摄影脚本。其中场景、机位、商品位置、光线和构图均为可延展的示例，不要求每张照搬。':'用户手写或预设风格作为偏好；用户明确要求的构图、禁用元素、空杯、白底等要求必须遵守，其余部分按每图目的发挥。'}全套统一主题气质、协调色系、字体体系与商品识别特征，不统一全部场景和摆位。允许同一主题下深浅背景、全貌与特写、生活场景与图解版式的变化；${p.kind==='sets'?'背景和构图可以自由选择装饰性配饰，配饰不得遮挡商品。':'按商品和任务选择少量呼应主题的图形、线条、局部放大或装饰，不固定套用星星月亮等元素。'}局部任务的具体构图和场景优先于全套指导中的示例，商品事实、用户明确要求与无文案设置始终优先。`;
}
function campaignPlanningGuidance(separateCopy=false,planningCopy=false,silentSets=false,sets=false){return `创意策划步骤：沿用用户已确定的传播主题；主题未确定时再按商品、人群与平台提炼。接着为每张图安排独立沟通目的，最后设计可落地的画面。不要直接把视觉分析拆成重复的商品摆拍，也不要为所有商品机械套用“治愈”“高级”。
globalVisualDirection 只写四项，用四个短段落输出：传播主题、创意概念、视觉识别、每屏分工。通常总计 180–300 个汉字，最多 400 个汉字；不复述市场背景、执行参数或系统约束。传播主题是一句有记忆点且贴合购买动机的话；创意概念说明如何把主题变成看得见的画面关系，不只堆“仪式感、高级感、治愈感”。视觉识别必须说明这些选择如何呼应当前商品的可见特色或购买动机，只确定协调色彩关系、字体层级和必要的图形语言，不把通用矩形框当默认识别，不强制每屏加框；${sets?'创意概念交代整套共用的拍摄现场及其可识别元素，视觉识别说明共用场景的色调和文字层级。逐图机位、景别和具体布光写在本图方案。':'不规定全套同一背景、台面、机位、布光，也不在此逐页罗列光线。'}每屏分工按本次实际任务顺序各写一个沟通目标，不复述全部提示词。
商品还原、参数来源、参考图用途和禁用功效由系统在执行时统一补充，禁止在 globalVisualDirection 中重复大段禁令、外观结构清单或道具免责声明；这些规则仍必须遵守。局部任务中的具体构图和场景优先于全局指导中的示例。
每张 role 写清“希望用户理解什么，以及为何值得继续看”；每张 prompt 必须独立写全：本图一个信息重点、商品景别与占比、符合任务目的的视觉关系（营销主题、可见证据、使用关系或信息结构）、局部光线、${silentSets?'无文字的视觉层级':separateCopy?'文字区位置、层级和排版，不重复文案原文':'主副标题的准确文字、位置和字号层级'}，以及真实商品约束。不要求每个类型都加入生活痕迹或图解。不要只写“暖光＋高级感＋留白”。${planningCopy?'':'有文案时标题用自然简短的情绪或利益表达，副文案提供有依据的信息；不要把“小巧表情近看更清楚”“完整外观”等内部策划说明直接当广告标题。'}无文案时完全取消文字，用画面表达主题。
视觉信息编排：海报营造第一眼主题；场景通过具体环境、合理道具或自然互动形成故事；细节通过有依据的局部特写、引导线或整体加局部展示新信息；多卖点图按已确认信息组织分区，不凑四大优势；参数图按实际信息量设计，不因参数少而猜数字、画空表或补造侧面。资料少时靠构图、情绪和生活场景丰富设计，不能靠虚构功能填版。
场景故事落实到单张 prompt：在适合的场景任务中，选择一个与购买动机有关的具体时刻，以真实可行的动作或生活痕迹表现“为什么此时想用它”，并交代动作、商品和环境之间的关系。可以有人物局部互动，也可以是刚用过的物件、自然摆放的生活痕迹；不强制每图加手、加人或加道具。动作不能暗示未确认的操作方式、受力能力、功能或性能，不遮挡关键外观，不通过低角度、广角等手段拉长或重塑商品。${sets?'参数与细节也能从同一现场取景，以少量环境线索延续场景，保留其独立的信息目的。纯白底或其他明确固定要求优先。':'白底、参数和细节任务服从其信息目的，不硬编故事。'}不同商品自行寻找合适时刻，不把夜灯、酒杯或任何示例当固定模板。
整套信息去重：${sets?'有文字的商品首图用自然品类名称和有依据的款式特征帮助识别，后续标题按本图证据或用途写，避免把“看得见”“看得清”等观察说明当作卖点。':'海报标题给出情绪入口或购买动机，'}场景呈现具体使用关系，细节提供一个新的可见证据，参数只交付已知事实。${planningCopy?'提交前去掉不影响理解的修饰；各图标题不重复同一句信息，除商品名与必要的识别词外，各页不反复使用相同卖点或副标题；':'除商品名与必要的识别词外，各页不要反复使用相同卖点或副标题；'}不可把“上窄下宽”“完整外观”等观察记录当成主要购买理由。${planningCopy?'':'主标题与副标题各司其职，不换句话重复同一内容；'}不为增加购买理由编造性能。参数少时缩短信息卡、减少重复商品名称，不加空表或靠推测填满页面。只有用户允许 AI 自行分配的智能组图可调整内容类型；自由组合中所选参数图仍需保留。
创意文案可以表达情绪和视觉体验，但不能暗示未确认的实际功效。例如夜灯的温暖氛围不等于改善睡眠、不刺眼、护眼、亲肤或整夜续航。不得生成未经提供的接口类型、电池容量、尺寸、认证、供货承诺；生成画面不能作为这些事实的证明。只在确有对应商品与依据时采用上述表现手法，勿把例子照搬到其他品类。`;}
// Model output is associated by identity; its array order has no meaning.
export function alignFixedPlanItems(items,tasks){
 const expectedIds=tasks.map(t=>t.id);
 const reject=(reason,itemIndex,actualId,details='')=>{
  const where=itemIndex===null?'整批':`第${itemIndex+1}项`;
  const field=itemIndex===null?'items':`items[${itemIndex}].taskId`;
  const actual=actualId===undefined?'缺失':JSON.stringify(actualId);
  throw Object.assign(new Error(`逐图方案固定任务标识校验失败：${where}${{missing:'缺少 taskId',duplicate:'taskId 重复',unknown:'taskId 未知',count:'数量不对'}[reason]}；预期 ID 集合：${JSON.stringify(expectedIds)}；实际${reason==='count'?'数量':' ID'}：${actual}${details}。`),{
   status:400,code:'PLAN_TASK_ID_'+reason.toUpperCase(),
   validation:{reason,field,itemIndex:itemIndex===null?null:itemIndex+1,expectedIds,actualId:actualId??null,expectedCount:tasks.length,actualCount:Array.isArray(items)?items.length:null,fragment:actual}
  });
 };
 if(!Array.isArray(items)||items.length!==tasks.length)reject('count',null,Array.isArray(items)?items.length:null);
 const byId=new Map();
 for(const [i,item]of items.entries()){
  const id=item?.taskId;
  if(id===undefined||id===null||id==='')reject('missing',i,id);
  if(!expectedIds.includes(id))reject('unknown',i,id);
  if(byId.has(id))reject('duplicate',i,id,`；首次出现在第${byId.get(id).index+1}项`);
  byId.set(id,{item,index:i});
 }
 return tasks.map(t=>byId.get(t.id).item);
}

export function galleryPrompt(p,batch){
  const requested=requestedDirections(p);if(!requested.length||requested.length>25)invalid('请选择 1–25 个任务方向。');
  const refs=(p.setsCopyWorkflow?productAssetIds(p):p.assetIds).map((k,i)=>({number:i+1,purpose:p.assetPurposes?.[k]==='spec'?'参数资料图：禁止视觉参考':'商品外观参考图'}));
  const planningCopy=p.kind==='sets'&&p.setsCopyWorkflow;
  const sources=p.setsCopyWorkflow?planningSources(p.kind==='sets'?{...p,brief:planningBriefWithoutAudience(planningBriefWithoutDuplicateName(p))}:p):null;
  const visual=p.kind==='sets'?(planningCopy?planningVisualInput(p):directionPlanningInput(p)):null;
  const theme=planningCopy?userPlanningTheme(p):p.manualTheme||visual?.selectedStyleDirection?.theme||'';
  const themeInput=planningCopy&&!theme?'用户未指定传播主题；策略和视觉方向的主题仅作参考，不构成用户指定主题。':'指定传播主题：'+JSON.stringify(theme);
  const silentSets=planningCopy&&p.language==='无文案';
  const campaignGuidance=planningCopy?campaignPlanningGuidance(!!sources,true,silentSets,true).replace('沿用用户已确定的传播主题；主题未确定时再按商品、人群与平台提炼。',theme?'沿用用户明确填写的指定传播主题，逐字沿用用户原文；策略和视觉方向的主题仅作参考。':'用户未指定传播主题，按商品、已选购买动机、人群与平台提炼；策略和视觉方向的主题仅作参考。'):campaignPlanningGuidance(!!sources,false,false,p.kind==='sets');
  const itemTemplate={name:'具体任务名称',cateName:'出图方向',directionInstanceId:'方向关联标识',role:'这张图的具体目的',outputKind:'main或detail',prompt:'独立可执行的完整描述词，含真实商品约束、具体构图、场景、光线、'+(silentSets?'纯图表达，不留文字区':sources?'文字区位置、层级和排版，不含文案原文':'文字内容与版式'),imgRatio:p.ratio,imgNum:1,referenceImageNumbers:[1]};
  const slots=batch?.slots.map((slot,index)=>({
    taskId:'T'+(index+1),name:'',cateName:slot.cateName,outputKind:slot.outputKind,role:slot.purpose||''
  }));
  const fixedSkeleton=batch?JSON.stringify({globalVisualDirection:'整套统一视觉指导',sharedScene:batch.sharedScene||'整套共用的具体拍摄场景',items:slots}):planningCopy&&p.setsPhotography?.tasks?.length?JSON.stringify({globalVisualDirection:'整套统一视觉指导',items:p.setsPhotography.tasks.map(t=>({...itemTemplate,taskId:t.id,cateName:t.cateName,role:t.purpose,outputKind:t.outputKind,...(sources?{goal:t.purpose,factBasis:'引用的商品事实',description:'构图'}:{})}))}):null;
  return `为电商商品策划整套独立可执行图片任务。商品：${p.product}。${sources?'策划资料（确认事实、用户要求、简报参考分别使用）：'+JSON.stringify(sources)+(planningCopy&&!Object.hasOwn(visual,'styleManual')?'':'\n手动风格：'+JSON.stringify(visual.styleManual))+'\n选中视觉方向：'+JSON.stringify(visual.selectedStyleDirection)+'\n'+themeInput:'商品事实与需求：'+p.brief+'。'+aplusSupplement(p)+'。视觉偏好：'+(visual?JSON.stringify(visual):p.style)}。平台：${p.platform}；市场：${p.market}；语种：${p.language}。参考图编号与用途：${JSON.stringify(refs)}。
${skuPlanning(p,{omitEmptySelections:planningCopy})}
${capacityCopyGuidance(p)}
${dimensionCopyGuidance(p)}
${batch&&p.planningMode==='smart'&&!p.explorationPending?'':explorationGuidance(p)}
${productFidelityGuidance(p)}
${p.kind==='sets'?setsProductOnlyGuidance:''}
${p.kind==='sets'?propPlatformGuidance(p):''}
${visualCoherenceGuidance(p)}
${commercePlanningGuidance(p,{sourcePacket:!!sources})}
${p.kind==='sets'?(p.setsCopyWorkflow?planningAudienceGuidance(p):audienceOutputGuidance):''}
参考编号协议：本次整套策划看到的是完整素材列表。所有items的prompt、role和referenceImageNumbers均使用上述原始素材编号；不要自行重排为逐图编号。系统将在绑定各任务参考图后统一转换为本任务发送顺序。自然语言只写“参考图N”，不写UUID、referenceAssetIds或其他内部字段。referenceImageNumbers可选商品图编号为${JSON.stringify(refs.filter(r=>r.purpose==='商品外观参考图').map(r=>r.number))}。${sources?'已确认规格仅从本次结构化资料读取，上图数值写入独立参数文案，图片输入仅为商品原图。':'参数资料图只用于读取已确认参数：需要展示的准确数值与单位直接写入prompt，并以“已提供的参数资料”说明来源，不要求生图时再次查看参数图。'}
${platformGuidance(p)} 请把适用的平台表达建议具体落实到统一视觉方向和每张任务的提示词中。
组图分工：主图负责吸引注意并完整识别商品；细节图负责用可见部位解释商品特点，先考虑全貌与局部的关系，不等同于铺满纹理的微距；场景图负责使用关系；参数图负责准确说明规格。智能组图依据本轮商品证据与图位容量分配这些用途，可合并相关信息或拆分独立证据；自由组合、品类模板和A+遵守用户所选模块。${planningCopy?setsShotGuidance(p,batch,requested):'每张图在信息内容、景别、主体占比、摆位或文字层级中至少有两项实质差异，不允许只换标题或背景复制主图。统一风格不等于统一构图。'}将选定视觉钩子落实到适合的任务，而非所有图片重复同一夸张效果。
${p.kind==='sets'?'':materialRenderingGuidance(p)}
${creativeDirectionGuidance(p)}
${campaignGuidance}${typographyGuidance(p)}
${p.preparedCreativeStrategy?'已单独完成策略分析，以下策略为本轮已确认的规划依据，请按它生成逐图方案，不重新选择购买动机，不修改策略，不重复输出creativeStrategy字段：'+JSON.stringify(planningCopy?planningStrategyHandoff(p.preparedCreativeStrategy):strategyHandoff(p.preparedCreativeStrategy)):strategyPlanningPrompt(p,{sourcePacket:!!sources})}
${aplusPlanningGuidance(p)}
统一视觉方向按上述四项简写；每个任务独立设计局部光线、材质的视觉呈现、文字与画面布局，不能把一张海报的提示词当成全套。保留参考商品外形、颜色、标识与比例；细节放大必须是同一商品相同部位的等比例观察，保留关键部件形状、间距、连接和小构件，不重新设计。${p.kind==='aplus'&&isDrinkware(p)?glassDetailGuidance:''}商品事实只取明确资料；禁止猜测尺寸、材质、认证、工艺、功效。场景、道具、文案与构图是创意表达，不代表商品事实。参数资料图不参与风格或外观参考。
组图方式：${p.planningMode||'smart'}；${planningCopy&&p.setsPhotography?.tasks?.length?'沿用已保存的固定任务及拍摄说明，不重新分配内容方向。':p.planningMode==='smart'?'AI 自行分配内容方向，保证任务互补。':'严格按选定方向逐项策划：'+JSON.stringify(requested)}。必须恰好 ${requested.length} 个任务。${p.planningMode==='free'&&p.freeTypes!==undefined?'各任务的出图类型与主图/详情页角色必须严格跟随所选方向顺序；主图比例 '+p.mainRatio+'，详情页比例 '+p.detailRatio+'。':p.mainCount!==undefined?`前 ${p.mainCount} 张为独立主图（main），比例 ${p.mainRatio}；其后 ${p.detailCount} 张为独立详情页图（detail），比例 ${p.detailRatio}，每张只生成一页，各页内容相互衔接。`:''}
${batch?'每项返回 taskId、name、role、photography、prompt、referenceImageNumbers、factBasis、description、lockedCopy。prompt 写可独立执行的商品约束、构图、场景、光线'+(silentSets?'':'与文字排版')+'。固定分工、方向标识、比例和张数由系统补齐。':''}
只返回JSON：${fixedSkeleton||JSON.stringify({globalVisualDirection:"整套统一视觉指导",items:[itemTemplate]})}。${fixedSkeleton?"以上为本次真实固定任务ID的输出骨架：逐项填写方案，原样沿用固定任务id，不生成、删改或用占位符替换taskId；每个ID必须且只能返回一次。":""}referenceImageNumbers 只能引用商品图编号。模型、尺寸、质量由本地设置补齐。
${copyGuidance(p)}
${batch?(batch.sharedScene?'sharedScene 逐字返回选中的整套共用拍摄场景。':'如选中的是旧版抽象方向，先按商品和购买动机把它落实为一个具体场景，写入 sharedScene，再安排逐图取景。'):''}
${batch?combinedPhotographyGuidance(batch):photographyPlanningGuidance(p)}
${batch?'沿用已选方向的配色、光感、材质和字体层级。空白 role 先写本图回答的购买疑问及可见证据，再写拍法、提示词和标题。相邻图回答不同问题，换机位、动作或措辞不算新内容；详情承接主图卖点时须补充具体证据。':''}
${sources?(batch?'每项另返回 ':'每项另返回 goal（购买沟通目的）、')+'factBasis（引用的商品事实）、description（构图）和 lockedCopy 对象，含 headline、subheadline、paramText 三个字符串。'+(silentSets?'':'文案原文只在 lockedCopy 中出现；prompt 描述画面，涉及文字时只描述文字区位置、层级和排版，不重复文案原文。')+(p.language==='无文案'?consumerCopyGuidance(p.language):'paramText 每行使用已确认的规格原值或名称：原值，无确认参数时留空。文字语种必须返回主标题，白底、亚马逊等任务类型不能覆盖用户的语种选择。无水印、背景不加字不等于整图无文案。禁止把字段说明或占位符当成标题。'+consumerCopyGuidance(p.language))+(planningCopy?(theme?'用户明确填写的指定主题须逐字沿用。':'用户未指定传播主题，由本次策划提炼。'):'指定主题非空时逐字沿用。')+''+(p.amazonCopyGuideline?'亚马逊用户提供的规范：'+p.amazonCopyGuideline:''):''}`;
}
export function combinedSetsPlan(out,p,config,batch){
  const aliases=batch.slots.map((s,i)=>({...s,id:'T'+(i+1)}));
  const items=alignFixedPlanItems(out?.items,aliases);
  const rows=items.map((item,i)=>({...item.photography,id:batch.slots[i].id,purpose:item.role}));
  const tasks=parsePhotographyTasks({tasks:rows},batch.slots,batch.basis.sources);
  const purposes=new Map();
  const placeholders=['按购买理由确定本图目的','在所选方向的使用场合中，以一个可见的商品使用关系表现本张购买理由','这张图的具体目的'];
  for(const [i,task] of tasks.entries()){
    if(batch.slots[i].purpose)continue;
    const purpose=task.purpose.replace(/[\s。！？.!?]+/gu,'');
    if(placeholders.some(value=>value.replace(/，/g,'')===purpose.replace(/，/g,'')))invalid('第'+(i+1)+'张的表现目的沿用了模板，请为本图填写具体商品信息。');
    if(purposes.has(purpose))invalid('第'+(i+1)+'张与第'+purposes.get(purpose)+'张的表现目的重复，请重新分配画面重点。');
    purposes.set(purpose,i+1);
  }
  const sharedScene=batch.sharedScene||(typeof out?.sharedScene==='string'?out.sharedScene.trim().slice(0,800):'');
  const setsPhotography={version:3,basisKey:batch.basisKey,tasks,...(sharedScene?{sharedScene}:{})};
  const mapped={...out,items:items.map(({photography,...item},i)=>{
    const name=[item.name,item.title,item.lockedCopy?.headline,tasks[i].purpose]
      .find(value=>typeof value==='string'&&value.trim());
    return {...item,name,taskId:tasks[i].id};
  })};
  return {...structuredPlan(mapped,{...p,setsPhotography},config,{requireStrategy:true}),setsPhotography};
}
export function structuredPlan(out,p,config,{requireStrategy=false}={}){
  const n=requestedDirections(p).length;
  const fixedTasks=p.kind==='sets'?p.setsPhotography?.tasks:null;
  const rawItems=out?.items;
  const rawIndices=new Map(Array.isArray(rawItems)?rawItems.map((c,i)=>[c?.taskId,i+1]):[]);
  const sourceVersion=randomUUID();
  if(fixedTasks?.length)out={...out,items:alignFixedPlanItems(out?.items,fixedTasks)};
  if(typeof out?.globalVisualDirection!=='string'||!out.globalVisualDirection.trim()||!Array.isArray(out.items)||out.items.length!==n)invalid('AI 策划必须返回统一视觉方向和符合数量的 items。');
  if(out.items.some(c=>typeof c.prompt!=='string'||!c.prompt.trim()||typeof c.name!=='string'||typeof c.role!=='string'))invalid('AI 策划的任务名称、目的或提示词不完整。');
  if(p.kind==='sets'&&out.items.some(c=>containsPurchaseAudienceLabel(c.name,c.cateName,c.description,c.prompt,c.lockedCopy?.headline,c.lockedCopy?.subheadline,c.lockedCopy?.paramText))){
    invalid('逐图方案含直接人群标签，请按具体画面和文案重新策划。');
  }
  const cards=out.items.map((row,i)=>{const fixed=fixedTasks?.[i];const c=fixed?{...row,typeId:fixed.typeId,cateName:fixed.cateName,outputKind:fixed.outputKind,referenceAssetIds:fixed.referenceAssetIds,skuIds:fixed.skuIds,role:fixed.purpose,goal:fixed.purpose}:row;const input=p.kind==='sets'&&p.setsCopyWorkflow?{...c,prompt:activeTypography(cleanCardPrompt(c.prompt),p,c.lockedCopy),referenceAssetIds:(c.referenceImageNumbers||[]).map(n=>productAssetIds(p)[Number(n)-1])}:p.kind==='sets'?separatePlanningReferences(c,p):c;
    if(p.kind==='sets'&&p.setsCopyWorkflow){if(!c.lockedCopy||['headline','subheadline','paramText'].some(k=>typeof c.lockedCopy[k]!=='string'))invalid('逐张策划缺少独立文案字段。');if(!input.referenceAssetIds.length)delete input.referenceAssetIds;}if(fixed?.referenceAssetIds?.length)input.referenceAssetIds=[...fixed.referenceAssetIds];const task=plannedTask({...input,id:fixed?.id||randomUUID(),taskSource:'ai'},i,p,config);if(p.kind==='sets'){task.copySource=newPlanSource(sourceVersion,c.prompt);task.copyReview=null;}return p.kind==='sets'?localizeTaskReferences(task,p.setsCopyWorkflow?{...p,assetIds:productAssetIds(p)}:p,{fromGlobal:true}):task;});
  if(p.kind==='sets'&&p.setsCopyWorkflow)assertSetsCopyReady(p,cards,{stage:'planning',rawIndices});
  requireSkuCoverage(p,cards);
  const creativeStrategy=p.kind==='sets'?(p.preparedCreativeStrategy?{...p.preparedCreativeStrategy}:normalizeCreativeStrategy(out.creativeStrategy,p,{required:requireStrategy})):null;
  // Clear the retired report when a new plan replaces the old one.
  const commercialVisual=null;
  let direction=out.globalVisualDirection;
  if(creativeStrategy&&requireStrategy){
    if(p.kind==='sets'&&p.setsCopyWorkflow){
      const specified=userPlanningTheme(p);
      if(specified)direction=/^\s*传播主题\s*[:：]/.test(direction)?direction.replace(/^\s*传播主题\s*[:：][\s\S]*?(?=\n\s*\n|\n\s*创意概念|$)/,()=>`传播主题：${specified}`):`传播主题：${specified}\n\n${direction}`;
    }else{const specified=p.manualTheme||(p.kind==='sets'?directionPlanningInput(p).selectedStyleDirection?.theme:'');if(specified)creativeStrategy.theme=specified;direction=/^\s*传播主题\s*[:：]/.test(direction)?direction.replace(/^\s*传播主题\s*[:：][\s\S]*?(?=\n\s*\n|\n\s*创意概念|$)/,()=>`传播主题：${creativeStrategy.theme}`):`传播主题：${creativeStrategy.theme}\n\n${direction}`;}
  }
  return {globalVisualDirection:cut(direction,6000),cards,...(p.kind==='sets'?{creativeStrategy,commercialVisual}:{} )};
}
export function presetPlan(p,config){
  const requested=requestedDirections(p);if(!requested.length||requested.length>25)invalid('请选择 1–25 个任务方向。');
  const visualStyle=['sets','setsLab'].includes(p.kind)
    ? JSON.stringify(directionPlanningInput(p)) : p.style;
  const globalVisualDirection=`${materialRenderingGuidance(p)}\n${platformGuidance(p)}\n${visualStyle}。${p.kind==='sets'?'全套从同一个拍摄场景独立取景，各图有不同的机位、光线和信息编排。保持商品外形、颜色、标识和比例一致。':'全套共享主题气质与协调色系，允许各图有独立光线、背景和信息编排，保持商品外形、颜色、标识和比例一致。'}画面表达可变化，商品事实仅用已提供资料。\n${creativeDirectionGuidance(p)}\n${copyGuidance(p)}`;
  const presetHeadline = { '无文案': '', English: 'A closer look', '日本語': '細部まで見る' }[p.language] ?? (p.product?.trim() || '商品细节');
  const sourceVersion=randomUUID();
  const cards=requested.map((d,i)=>plannedTask({...(p.kind==='sets'?{lockedCopy:{headline:presetHeadline,subheadline:'',paramText:''}}:{}),name:d.name,cateName:d.name,directionInstanceId:`${d.id}-${i+1}`,role:d.goal,prompt:`商品：${p.product}。任务：${d.name}。${d.goal}\n${p.kind==='sets'?'':p.brief}\n${aplusSupplement(p)}\n${imageRoleGuidance({...d,title:d.name,description:d.goal})}\n${p.kind==='sets'?'':materialRenderingGuidance(p)}\n${platformGuidance(p)}\n风格：${visualStyle}。销售平台：${p.platform}；市场：${p.market}；语种：${p.language}。保持参考商品的外形、颜色、结构和标识。参数只用明确资料。\n${copyGuidance(p)}`,imgNum:1,taskSource:p.executionMode==='quick'?'quick':'demo'},i,p,config));
  if(p.kind==='sets')for(const card of cards){
    card.copySource={...newPlanSource(sourceVersion,card.prompt),evidence:'local-preset'};
  }
  if(p.kind==='aplus')for(const card of cards)card.prompt+='\n'+aplusGenerationGuidance(p);
  requireSkuCoverage(p,cards);
  return {globalVisualDirection,cards,...(p.kind==='sets'?{creativeStrategy:null,commercialVisual:null}:{})};
}
export function snapshotBatch(p,cards,settings,batchId=randomUUID()){
  if(multiSku(p)){requireSkuCoverage(p,p.cards);for(const c of cards)if(!c.skuIds?.length)invalid('每张图片至少选择一个 SKU。');}
  if(!cards.length)invalid('请至少选择一张任务卡片。');
  if(cards.reduce((n,c)=>n+c.imgNum,0)>80)invalid('单批最多生成 80 张图片。');
  const snapshot=structuredClone(p);
  const createdAt=new Date().toISOString();
  const jobs=cards.flatMap(original=>{
    if(original.referenceNeedsReview)invalid('商品参考图已移除，请重新策划或更新该图方案后再生成。');
    let c=p.kind==='sets'?localizeTaskReferences(original,p):original;
    if(p.kind==='sets')c={...c,informationPlan:buildInformationPlan(p,c)};
    if(p.kind==='sets'&&pausedSkuConflict(p,c))invalid('款式或参考图已更改，请重新策划或开启多 SKU 更新该图方案。');
    if(multiSku(p)&&c.skuNeedsRewrite)invalid('展示 SKU 已更改，请先更新该图方案再生成。');
    if(!c.prompt.trim()||!c.referenceAssetIds.length)invalid('每张任务需要完整提示词及至少一张商品参考图。');
    const compiled=p.kind==='sets'?compileImageExecution(p,c):null;
    return Array.from({length:c.imgNum},(_,outputIndex)=>({id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:c.id,cardIndex:c.index,outputIndex,title:c.title,task:structuredClone(c),...(compiled?{execution:{...compiled.execution}}:{}),prompt:compiled?compiled.prompt:p.kind==='clothing'?`服装参考图在前，最后一张是基准模特图。仅复用基准模特的人物外观，不继承原有服装。目标服装以服装参考图为准。\n${c.prompt}\n整套统一视觉指导：${p.globalVisualDirection||''}\n保留服装真实结构、原色、纹理、图案与原有标识。不得根据未知细节补画，不新增文字、Logo、水印。`:`${p.kind==='clothing'?'服装参考图在前，最后一张是基准模特图。仅复用基准模特的人物外观，服装以其余参考图为准。保持人物身份、服装版型、颜色、图案与细节一致，不继承模特图原有服装。不新增文字或水印。\n':''}${c.prompt}\n${imageRoleGuidance(c)}\n${materialRenderingGuidance(p)}\n${platformGuidance(p)}\n整套统一视觉指导：${p.globalVisualDirection||p.style}\n${creativeDirectionGuidance(p)}\n${aplusSupplement(p)}\n用户商品资料：${p.brief.split(/\n\n6\. 视觉风格/)[0]}\n商品一致性约束：严格保持原图中的商品外形、结构、颜色、标识和比例。不要虚构尺寸、材质、认证、工艺或功效。场景和视觉效果为创意表达。\n${copyGuidance(p)}`,globalVisualDirection:p.globalVisualDirection||p.style,assetIds:p.kind==='clothing'?[...c.referenceAssetIds,p.modelAssetId]:[...c.referenceAssetIds],clothing:p.kind==='clothing',mode:p.mode,size:c.size,quality:c.quality,model:c.model||p.globalImageModel||settings.imageModel,status:'queued',createdAt,updatedAt:createdAt}));
  });
  if(multiSku(p)&&p.kind!=='sets')for(const job of jobs)job.prompt+=skuExecution(p,job.task);
  if(p.kind==='aplus'){
    const guidance=aplusGenerationGuidance(p);
    for(const job of jobs)if(!job.task.prompt.includes(guidance))job.prompt+='\n'+guidance;
  }
  for(const job of jobs){if(p.kind==='sets')continue;const note=dimensionCopyGuidance(p,job.task);if(note)job.prompt+='\n'+note;}
  return {batch:{id:batchId,projectId:p.id,projectName:p.name,schemaVersion:2,snapshot,globalVisualDirection:p.globalVisualDirection||p.style,createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
export function batchSummary(batch,jobs){
  const list=jobs.filter(j=>j.batchId===batch.id),counts={queued:0,running:0,succeeded:0,failed:0};for(const j of list)counts[j.status]++;
  const status=counts.running?'running':counts.queued?'queued':counts.failed?(counts.succeeded?'partial':'failed'):'succeeded';
  return {...batch,status,counts,total:list.length};
}

function aplusSupplement(p){return p.kind==='aplus'&&p.aplusSupplement?.trim()?`A+ 补充要求：${p.aplusSupplement.trim()}`:'';}
