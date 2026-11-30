import {planningSources} from './sets-copy.mjs';
import {createHash} from 'node:crypto';
import {directionPlanningInput,manualStyle} from '../public/visual-directions.js';
const clean=(v,n=1000)=>typeof v==='string'?v.trim().slice(0,n):'';
export function strategySources(p){
 const sources=[];
 const add=(id,kind,text)=>{if(text)sources.push({id,kind,text:clean(text,12000)});};
 add('product','provided-name',p.product);
 if(p.setsCopyWorkflow){const {confirmedFacts}=planningSources(p);add('confirmed-selling','provided-description',confirmedFacts.sellingPoints);for(const [i,s] of confirmedFacts.specifications.entries())add('confirmed-'+i,'explicit-selection',s.label+'：'+s.value);}
 let section=0;
 for(const [i,line] of String(p.setsCopyWorkflow?'':p.brief||'').split('\n').entries()){
  const heading=line.match(/^\s*(\d+)[.、．]/);if(heading){section=Number(heading[1]);continue;}
  if(!line.trim()||section===6)continue;
  add('brief-'+i,/建议|推测|待确认|待核对/.test(line)||[3,4].includes(section)&&p.analysisSource==='ai'?'inspiration':p.analysisSource==='ai'?'ai-summary-to-check':'provided-description',line);
 }
 add('preference','explicit-preference',manualStyle(p));
 add('material','explicit-selection',p.material);add('temperature','explicit-selection',p.temperatureRange);
 for(const [i,id] of (p.assetIds||[]).entries())sources.push({id:'image-'+(i+1),kind:p.assetPurposes?.[id]==='spec'?'parameter-image':'product-image',number:i+1});
 for(const sku of p.skus||[])add('sku-'+sku.id,'sku-provided',`${sku.name}：${sku.specs||''}`);
 // External cases remain inspiration, never evidence about this product.
 for(const [i,s] of (p.webResearch?.status==='succeeded'&&p.webResearch.scope==='commerce-images'?p.webResearch.sources||[]:[]).entries())add('case-'+(i+1),'external-inspiration',s.analysis?.takeaway);
 return sources;
}
export function strategyInputKey(p){return createHash('sha256').update(JSON.stringify([p.product,p.brief,p.setsCopyWorkflow?planningSources(p).confirmedFacts:null,p.userRequirements,p.manualTheme,directionPlanningInput(p),p.platform,p.language,p.material,p.temperatureRange,p.assetIds,p.assetPurposes,p.skus])).digest('hex').slice(0,24);}
export function strategyPlanningPrompt(p,{sourcePacket=false}={}){
 if(p.kind!=='sets')return '';
 return `购买动机与策略挖掘：资料是理解商品的起点，不是创意边界。先区分直接资料、图像观察、AI建议与外部启发，再探索“商品特点→对人的意义→在意它的具体情境→选择它的理由”。不把紫色、庆祝或任何示例变成所有商品模板，不以改写简报代替挖掘。人群、心理、动机均是待验证假设，不能称调研结论。AI推荐场景不得自动变成用户要求，图像观察不能推出未知材质与性能。
本轮可引用来源：${JSON.stringify(sourcePacket?strategySources(p).map(({id,kind})=>({id,kind})):strategySources(p))}
在同一次策划中先形成2–3个实质不同的购买动机方向，再选一个。每个方向填写basis来源ID、meaning特点对人的意义、motivation购买动机假设、occasion具体情境、visualProof不用标题也能表达的商品与画面关系、tradeoff取舍、checks四项简短评估：productFit商品关联、distinctiveness换商品是否仍通用、visualFeasibility画面是否可落地、claimBoundary是否依赖未知承诺。不能只换颜色或措辞充当不同方向。不要求每项评价优秀，给出具体不足。选定后说明为何优于其他方向，并记录uncertainties。theme传播主题优先沿用用户已确定的主题。主题未确定时从所选购买动机方向提炼；globalVisualDirection的传播主题与theme一致。尺寸、白底和细节图服从各自信息目的，不硬套情绪场景。用户明确选择和限制优先。
返回JSON新增creativeStrategy字段：{"evidence":[{"sourceId":"image-1","observation":"当前图片中明确可见特色"}],"directions":[{"id":"a","basis":["image-1"],"meaning":"特点对人的意义","motivation":"购买动机假设","occasion":"具体情境","visualProof":"可见画面关系","tradeoff":"该方向的取舍","checks":{"productFit":"具体评价","distinctiveness":"具体评价","visualFeasibility":"具体评价","claimBoundary":"具体评价"}}],"selectedId":"a","selectionReason":"比较后选择的理由","theme":"传播主题","uncertainties":["仍未验证的假设"]}。directions必须2–3项，全部basis引用上列来源ID；evidence为1–8项可追溯观察，不将来源标签作为事实证明。只在creativeStrategy中保存比较摘要，不输出思维过程，不增加图片任务或额外调用。`;
}
export function normalizeCreativeStrategy(raw,p,{required=false}={}){
 if(!raw){if(required)throw Object.assign(Error('策划未返回购买动机与策略依据，原方案保留，请重新策划。'),{status:400});return null;}
 const fail=()=>{throw Object.assign(Error('策划策略的来源或比较结果不完整，原方案保留，请重新策划。'),{status:400});};
 const sources=strategySources(p),ids=new Set(sources.map(s=>s.id)),valid=(v,max=1200)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(!Array.isArray(raw.evidence)||raw.evidence.length<1||raw.evidence.length>8||raw.evidence.some(e=>!ids.has(e.sourceId)||!valid(e.observation)))fail();
 if(!Array.isArray(raw.directions)||raw.directions.length<2||raw.directions.length>3)fail();
 const seen=new Set(),motivations=new Set();
 const directions=raw.directions.map(d=>{
  if(!valid(d.id,60)||seen.has(d.id)||!Array.isArray(d.basis)||!d.basis.length||d.basis.length>12||d.basis.some(id=>!ids.has(id))||['meaning','motivation','occasion','visualProof','tradeoff'].some(k=>!valid(d[k]))||['productFit','distinctiveness','visualFeasibility','claimBoundary'].some(k=>!valid(d.checks?.[k],600)))fail();
  if(!d.basis.some(id=>sources.some(s=>s.id===id&&!['inspiration','external-inspiration','explicit-preference'].includes(s.kind))))fail();
  seen.add(d.id);const key=d.motivation.replace(/\s|[，。！？]/g,'');if(motivations.has(key))fail();motivations.add(key);
  return Object.fromEntries([['id',d.id],['basis',[...new Set(d.basis)]],...['meaning','motivation','occasion','visualProof','tradeoff'].map(k=>[k,clean(d[k])]),['checks',Object.fromEntries(['productFit','distinctiveness','visualFeasibility','claimBoundary'].map(k=>[k,clean(d.checks[k],600)]))]]);
 });
 if(!seen.has(raw.selectedId)||!valid(raw.selectionReason)||!valid(raw.theme,250)||!Array.isArray(raw.uncertainties)||!raw.uncertainties.length||raw.uncertainties.length>6||raw.uncertainties.some(v=>!valid(v,600)))fail();
 const used=new Set([...raw.evidence.map(e=>e.sourceId),...directions.flatMap(d=>d.basis)]);
 return {version:1,status:'hypothesis',inputKey:strategyInputKey(p),sources:sources.filter(s=>used.has(s.id)),evidence:raw.evidence.map(e=>({sourceId:e.sourceId,observation:clean(e.observation)})),directions,selectedId:raw.selectedId,selectionReason:clean(raw.selectionReason),theme:clean(raw.theme,250),uncertainties:raw.uncertainties.map(v=>clean(v,600))};
}
export function strategyExecutionGuidance(p){
 const s=p.creativeStrategy;if(!s||s.inputKey!==strategyInputKey(p))return '';
 const selected=s.directions.find(d=>d.id===s.selectedId);
 return '本轮已选策略（创意假设，不是商品事实或用户要求；用户编辑的主题、逐图方案和明确限制优先）：'+JSON.stringify({theme:s.theme,selected,uncertainties:s.uncertainties})+'。营销图检验遮去标题后能否看懂该购买理由；场景、细节、尺寸图各自提供不同信息，不强行重复相同场景。';
}
