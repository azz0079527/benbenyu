import {planningSources} from './sets-copy.mjs';
import {createHash} from 'node:crypto';
import {directionPlanningInput,manualStyle} from '../public/visual-directions.js';
import {purchaseAudienceGuidance,audienceOutputGuidance} from './purchase-audience-input.mjs';
const clean=(v,n=1000)=>typeof v==='string'?v.trim().slice(0,n):'';
export function strategySources(p){
 const sources=[];
 const add=(id,kind,text)=>{if(text)sources.push({id,kind,text:clean(text,12000)});};
 add('product','provided-name',p.product);
 if(p.setsCopyWorkflow){const {confirmedFacts}=planningSources(p);add('confirmed-selling','provided-description',confirmedFacts.sellingPoints);for(const [i,s] of confirmedFacts.specifications.entries())add('confirmed-'+i,'explicit-selection',s.label+'：'+s.value);}
 if(p.setsCopyWorkflow)add('current-brief','product-brief-to-check',p.brief);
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
已填写的创作要求：${JSON.stringify(p.userRequirements||'')}
${p.setsCopyWorkflow?'current-brief 是商品页当前简报原文，包含名称、核心卖点、规格、可能的建议和资料核对提醒。优先用能由外观图或明确提供的资料支持的卖点和规格。待核对、冲突、推测、适用人群与场景建议均不得作为商品事实。页面查看不等于事实确认。':''}
${purchaseAudienceGuidance(p,'strategy')||'用户未选购买人群，简报中的人群建议不构成本轮约束。'}商家可见的策略说明可以保留已选人群名称。${audienceOutputGuidance}
待验证事项（uncertainties）列 1–6 条最相关的未验证假设或资料疑点，确有更多相关事项时可以多列。每条使用非空短句，最多 600 字。
在同一次策划中先形成2–3个实质不同的购买动机方向，再选一个。每个方向填写basis来源ID、meaning特点对人的意义、motivation购买动机假设、occasion具体情境、visualProof不用标题也能表达的商品与画面关系、tradeoff取舍、checks四项简短评估：productFit商品关联、distinctiveness换商品是否仍通用、visualFeasibility画面是否可落地、claimBoundary是否依赖未知承诺。不能只换颜色或措辞充当不同方向。不要求每项评价优秀，给出具体不足。选定后说明为何优于其他方向，并记录uncertainties。theme传播主题优先沿用用户已确定的主题。主题未确定时从所选购买动机方向提炼；globalVisualDirection的传播主题与theme一致。尺寸、白底和细节图服从各自信息目的，不硬套情绪场景。用户明确选择和限制优先。
返回JSON新增creativeStrategy字段：{"evidence":[{"sourceId":"image-1","observation":"当前图片中明确可见特色"}],"directions":[{"id":"a","basis":["image-1"],"meaning":"特点对人的意义","motivation":"购买动机假设","occasion":"具体情境","visualProof":"可见画面关系","tradeoff":"该方向的取舍","checks":{"productFit":"具体评价","distinctiveness":"具体评价","visualFeasibility":"具体评价","claimBoundary":"具体评价"}}],"selectedId":"a","selectionReason":"比较后选择的理由","theme":"传播主题","uncertainties":["仍未验证的假设"]}。directions必须2–3项，全部basis引用上列来源ID；evidence为1–8项可追溯观察，不将来源标签作为事实证明。只在creativeStrategy中保存比较摘要，不输出思维过程，不增加图片任务或额外调用。`;
}
export function normalizeCreativeStrategy(raw,p,{required=false}={}){
 if(!raw){if(required)throw Object.assign(Error('策划未返回购买动机与策略依据，原方案保留，请重新策划。'),{status:400});return null;}
 const fail=reason=>{throw Object.assign(Error(reason+'。请重试。'),{status:400});};
 const requireText=(value,label,max)=>{
  if(typeof value!=='string')fail(label+'缺失或格式不正确');
  if(!value.trim())fail(label+'为空');
  if(value.length>max)fail(label+'超过 '+max+' 字');
 };
 const requireList=(value,label,min,max)=>{
  if(!Array.isArray(value))fail(label+'缺失或格式不正确');
  if(value.length<min||value.length>max)fail(label+'应有 '+min+'–'+max+' 项，本次返回 '+value.length+' 项');
 };
 const sources=strategySources(p),sourceById=new Map(sources.map(s=>[s.id,s]));
 const directionFields={meaning:'商品特点对人的意义',motivation:'购买动机',occasion:'使用情境',visualProof:'画面表达',tradeoff:'方向取舍'};
 const checkFields={productFit:'商品关联',distinctiveness:'差异性',visualFeasibility:'画面可行性',claimBoundary:'宣称边界'};
 if(typeof raw!=='object'||Array.isArray(raw))fail('模型返回的策略格式不正确');
 requireList(raw.evidence,'商品依据',1,8);
 raw.evidence.forEach((entry,i)=>{
  const label='第 '+(i+1)+' 条商品依据';
  if(!sourceById.has(entry?.sourceId))fail(label+'引用了缺失或无效的来源编号');
  requireText(entry.observation,label+'的观察说明',1200);
 });
 requireList(raw.directions,'购买动机方向',2,3);
 const seen=new Set(),motivations=new Set();
 const directions=raw.directions.map((d,i)=>{
  const label='第 '+(i+1)+' 个方向';
  requireText(d?.id,label+'的编号',60);
  if(seen.has(d.id))fail(label+'的编号与前面的方向重复');
  requireList(d.basis,label+'的依据引用',1,12);
  const invalidIndex=d.basis.findIndex(id=>!sourceById.has(id));
  if(invalidIndex!==-1)fail(label+'的第 '+(invalidIndex+1)+' 条依据引用了无效的来源编号');
  if(!d.basis.some(id=>!['inspiration','external-inspiration','explicit-preference'].includes(sourceById.get(id).kind))){
   fail(label+'只引用了建议、外部案例或偏好，缺少商品依据');
  }
  for(const [key,name] of Object.entries(directionFields))requireText(d[key],label+'的'+name,1200);
  for(const [key,name] of Object.entries(checkFields))requireText(d.checks?.[key],label+'的「'+name+'」评估',600);
  seen.add(d.id);
  const key=d.motivation.replace(/\s|[，。！？]/g,'');
  if(motivations.has(key))fail(label+'的购买动机与前面的方向重复');
  motivations.add(key);
  return {id:d.id,basis:[...new Set(d.basis)],
   ...Object.fromEntries(Object.keys(directionFields).map(k=>[k,clean(d[k])])),
   checks:Object.fromEntries(Object.keys(checkFields).map(k=>[k,clean(d.checks[k],600)]))};
 });
 if(!seen.has(raw.selectedId))fail('模型推荐的方向缺失或与返回的方向不匹配');
 requireText(raw.selectionReason,'推荐理由',1200);
 requireText(raw.theme,'传播主题',250);
 if(!Array.isArray(raw.uncertainties))fail('待验证事项格式校验失败，应返回列表');
 if(!raw.uncertainties.length)fail('待验证事项数量校验失败，应至少返回 1 项，本次返回 0 项');
 raw.uncertainties.forEach((value,i)=>requireText(value,'待验证事项文本校验失败，第 '+(i+1)+' 项',600));
 const used=new Set([...raw.evidence.map(e=>e.sourceId),...directions.flatMap(d=>d.basis)]);
 return {version:1,status:'hypothesis',inputKey:strategyInputKey(p),sources:sources.filter(s=>used.has(s.id)),evidence:raw.evidence.map(e=>({sourceId:e.sourceId,observation:clean(e.observation)})),directions,selectedId:raw.selectedId,selectionReason:clean(raw.selectionReason),theme:clean(raw.theme,250),uncertainties:raw.uncertainties.map(v=>clean(v,600))};
}
export function strategyHandoff(strategy){
 const selected=strategy.directions.find(direction=>direction.id===strategy.selectedId);
 if(!selected)return null;
 const {motivation,basis,occasion,tradeoff}=selected;
 const quotes=strategy.version===2?basis:basis.flatMap(id=>{
  const source=strategy.sources?.find(row=>row.id===id);
  return source?.text&&['provided-description','explicit-selection','sku-provided'].includes(source.kind)?[source.text]:[];
 });
 return {theme:strategy.theme,selected:{motivation,basis:quotes,occasion,tradeoff},uncertainties:strategy.uncertainties};
}
export function strategyExecutionGuidance(p){
 const s=p.creativeStrategy;if(!s||s.inputKey!==strategyInputKey(p))return '';
 const strategy=strategyHandoff(s);
 if(!strategy)return '';
 return '本轮已选策略（创意假设，不是商品事实或用户要求；用户编辑的主题、逐图方案和明确限制优先）：'+JSON.stringify(strategy)+'。营销图检验遮去标题后能否看懂该购买理由；场景、细节、尺寸图各自提供不同信息，不强行重复相同场景。';
}
