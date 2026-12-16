import {measurementNote} from './dimension-copy.mjs';
const aliases={height:['总高度','总高','高度','高'],width:['宽度','宽'],length:['长度','长'],depth:['深度','深'],thickness:['厚度'],diameter:['杯口直径','口径','直径'],baseDiameter:['底座直径','底径'],capacity:['容量'],weight:['重量','净重'],material:['材质'],temperature:['温度范围','耐温范围']};
const spatial=new Set(['height','width','length','depth','thickness','diameter','baseDiameter']);
const labels=Object.entries(aliases).flatMap(([key,names])=>names.map(name=>({key,name}))).sort((a,b)=>b.name.length-a.name.length);
export const specificationKey=label=>labels.find(entry=>entry.name===label)?.key||label;
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const names=labels.map(x=>escape(x.name)).join('|');
const pattern=new RegExp('^('+names+')\\s*[:：]?\\s*(.+)$');
export const parameterSection=/(?:^|\n)[ \t]*5\s*[.、．][ \t]*具体参数[ \t]*\r?\n([\s\S]*?)(?=\n\s*(?:资料核对提醒|6[.、．])|$)/;
const section=brief=>String(brief||'').match(parameterSection)?.[1]||'';
export const isAutomaticSpec=key=>spatial.has(key)||key==='capacity'||key==='weight';
export const sameMeasurement=value=>value.replace(/\s+/g,'').toUpperCase();
export const specIdentity=fact=>JSON.stringify([fact.skuId||null,fact.key||specificationKey(fact.label)]);
function extract(text,source,skuId){
 const result=[];
 const normalized=String(text||'').replace(new RegExp('([\\s，,；;])(?=(?:'+names+')\\s*[:：])','g'),'\n');
 for(const line of normalized.split(/\n|；|;/)){
  // Match a field at a boundary; never interpret prose mentioning a number.
  const m=line.trim().match(pattern);if(!m)continue;
   const key=labels.find(x=>x.name===m[1]).key;let value=m[2].trim();
   const stop=value.search(new RegExp('\\s+(?:'+labels.map(x=>escape(x.name)).join('|')+')\\s*[:：]'));if(stop>=0)value=value.slice(0,stop).trim();
   if(!value||/未提供|待确认|待核对|建议|推测|约为|不详/.test(value))continue;
   if(!['material','temperature'].includes(key)&&!/^\d+(?:\.\d+)?\s*(?:(?:±|~|～|—|–|-)\s*\d+(?:\.\d+)?)?\s*(?:mm|cm|mL|ml|L|g|kg|毫米|厘米|毫升|升|克|千克)$/i.test(value))continue;
   if(spatial.has(key)&&!/(?:mm|cm|毫米|厘米)$/i.test(value))continue;
   if(key==='capacity'&&!/(?:ml|L|毫升|升)$/i.test(value))continue;
   if(key==='weight'&&!/(?:kg|g|克|千克)$/i.test(value))continue;
   result.push({key,label:m[1],value,source,skuId:skuId||null,kind:spatial.has(key)?'dimension':'attribute'});
 }
 return result;
}
export function parameterRows(value,project){
 const skus=project.multiSku?project.skus||[]:[];
 return String(value||'').split(/\r?\n/).flatMap(row=>{
  const line=row.trim();
  if(!line||line==='未提供')return [];
  const matches=skus.filter(sku=>sku.name&&(line.startsWith(sku.name+'：')||line.startsWith(sku.name+':')));
  const sku=matches.length===1?matches[0]:null;
  const body=sku?line.slice(sku.name.length+1):line;
  return body.split(/[；;]/).map(part=>{
   const field=part.trim();
   const label=field.match(pattern)?.[1]||field.split(/[:：]/).at(-2)?.trim();
   const key=specificationKey(label);
   const fact=extract(field,'brief-parameters',sku?.id)[0];
   return {line:sku?sku.name+'：'+field:field,sku,key,fact};
  });
 });
}
export function specificationFacts(p,card){
 const raw=section(p.brief),facts=[];
 if(p.multiSku){
  const skus=(p.skus||[]).filter(s=>!card||card.skuIds?.includes(s.id));
  for(const sku of skus){
   const unique=(p.skus||[]).filter(s=>s.name===sku.name).length===1;
   const lines=unique?raw.split('\n').filter(l=>l.trim().startsWith(sku.name+'：')||l.trim().startsWith(sku.name+':')).map(l=>l.trim().slice(sku.name.length+1)).join('\n'):'';
   facts.push(...extract(lines,'brief-named-sku',sku.id),...extract(sku.specs,'sku-specs',sku.id));
   if(sku.material)facts.push({key:'material',label:'材质',value:sku.material,source:'sku-material',skuId:sku.id,kind:'attribute'});
   if(sku.temperatureRange)facts.push({key:'temperature',label:'温度范围',value:sku.temperatureRange,source:'sku-temperature',skuId:sku.id,kind:'attribute'});
  }
 }else{
  facts.push(...extract(raw,'brief-parameters'));
  for(const [key,value] of [['material',p.material],['temperature',p.temperatureRange]])if(value)facts.push({key,label:key==='material'?'材质':'温度范围',value,source:'explicit-selection',skuId:null,kind:'attribute'});
 }
 if(p.setsCopyWorkflow){
  const currentSpecImage=p.assetIds?.some(id=>p.assetPurposes?.[id]==='spec'&&(!p.analysisAssetIds||p.analysisAssetIds.includes(id)));
  if(p.analysisSource==='ai'&&!currentSpecImage){
   for(let i=facts.length-1;i>=0;i--)if(isAutomaticSpec(facts[i].key)&&facts[i].source.startsWith('brief-'))facts.splice(i,1);
  }
  const selected=id=>!id||!card||card.skuIds?.includes(id);
  for(const row of parameterRows(section(p.analysisUserBrief),p)){
   if(row.fact&&isAutomaticSpec(row.key)&&(!p.multiSku||row.sku)&&selected(row.fact.skuId))facts.push({...row.fact,source:'manual-brief'});
  }
  for(const row of p.confirmedSpecs||[])if(selected(row.skuId)){
   const key=specificationKey(row.label);
   facts.push({...row,key,source:'manual-spec',kind:spatial.has(key)?'dimension':'attribute'});
  }
 }
 const groups=new Map();for(const fact of facts){const id=specIdentity(fact);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(fact);}
 const fields=[],conflicts=[];
 for(const group of groups.values()){
  const explicit=group.filter(f=>f.source==='manual-spec');
  const manual=group.filter(f=>f.source==='manual-brief'||f.source==='sku-specs');
  const values=explicit.length?explicit:p.setsCopyWorkflow&&isAutomaticSpec(group[0].key)&&manual.length?manual:group;
  const unique=[...new Map(values.map(x=>[isAutomaticSpec(x.key)?sameMeasurement(x.value):x.value,x.value])).values()];
  if(unique.length>1)conflicts.push({key:values[0].key,skuId:values[0].skuId,values:unique,sources:values.map(x=>({source:x.source,value:x.value}))});
  else {
   const chosen=values[0];
   const sameBrief=chosen.source==='manual-brief'&&group.find(f=>f.source.startsWith('brief-')&&f.value===chosen.value&&f.label===chosen.label);
   fields.push({...sameBrief||chosen,sources:sameBrief?[sameBrief.source]:[...new Set(values.map(x=>x.source))]});
  }
 }
 return {fields,conflicts,unparsedSource:raw};
}
export function imagePurpose(card={}){
 const type=card.typeId||'';
 if(type==='custom')return /尺寸|规格|参数/.test(card.cateName||card.title||card.name||'')?'specification':'custom';
 if(type==='specs'||type==='specs-detail')return 'specification';
 if(/^(?:poster|promotion|hero)/.test(type))return 'attention';
 if(/^(?:scene|usage|inuse|hand)/.test(type))return 'usage';
 if(/^(?:detail-main|design-detail|detail)$/.test(type))return 'detail';
 if(/^benefit/.test(type))return 'benefit';
 const category=card.cateName||'';
 const purposeLabel=!type&&/^独立(?:主图|详情页图)$/.test(category)?(card.title||card.name||''):category||card.title||card.name||'';
 if(/尺寸|规格|参数/.test(purposeLabel))return 'specification';
 if(/poster|promotion|hero/.test(type)||/营销|海报|首屏/.test(card.cateName||''))return 'attention';
 if(/scene|usage|inuse|hand/.test(type)||/场景|使用/.test(card.cateName||''))return 'usage';
 if(/detail-main|design-detail/.test(type)||/细节|特写/.test(card.cateName||''))return 'detail';
 if(/benefit/.test(type)||/卖点/.test(card.cateName||''))return 'benefit';
 return 'display';
}
export function buildInformationPlan(p,card){
 const purpose=imagePurpose(card),facts=specificationFacts(p,card);
 const base={version:1,purpose,goal:{specification:'让买家理解商品大小与已确认规格',attention:'让买家识别商品并产生继续了解的动机',usage:'让买家理解商品的自然使用关系',detail:'用可见部位解释全貌看不清的细节',benefit:'用有依据的画面解释一个购买理由',display:'清楚识别商品外观',custom:'按用户自定义任务沟通'}[purpose]};
 if(purpose!=='specification')return base;
 const dimensions=facts.fields.filter(f=>f.kind==='dimension'),attributes=facts.fields.filter(f=>f.kind==='attribute');
 const skuCount=p.multiSku?(p.skus||[]).filter(s=>!card||card.skuIds?.includes(s.id)).length:0;
 return {...base,facts,groups:{dimensions,attributes},layout:{mode:skuCount>1?'grouped-products':dimensions.length?'annotated-product':'product-and-facts',reason:skuCount>1?'多款参数分别归属，逐款分组':dimensions.length?'存在可对应商品部位的明确尺寸':'缺少可靠空间尺寸，只组织已有属性',ratio:card.imgRatio||p.detailRatio||p.ratio||'1:1',density:facts.fields.length>5?'compact':'normal'},measurementNote:p.language==='无文案'?null:measurementNote,checks:['数值、单位、公差与来源一致','每条尺寸线对应正确部位与SKU','属性不伪装为空间尺寸','商品轮廓完整可辨','文字与标注在手机端可读','未提供的底径等尺寸不补写']};
}
export function informationPlanningGuidance(p,{stage='plan',card}={}){
 if(p.kind!=='sets')return '';
 const plan=card?buildInformationPlan(p,card):{version:1,facts:specificationFacts(p)};
 return `程序信息组织：${JSON.stringify(plan)}\n先明确每图沟通目标，再选信息，最后选表达方式。尺寸类的空间尺寸应对应商品真实部位，用尺寸线或清楚的部位引导表达；容量、重量、材质、温度属于属性，安排独立辅助区，不画成长度。多SKU逐款分组，不交叉标注。缺少空间尺寸时选择商品与简洁属性排版，不凭空补尺寸线。参数多时缩短冗余标题、减少装饰和合理分组，不靠缩小字号塞进表格。商品形态、信息量、画幅与用户要求共同决定布局，不固定左右栏、颜色、占比或标注数量，不默认所有参数逐行横线列表。只把已知数字标到明确部位；不确定部位或冲突参数不标，原值、单位、公差不改。机器提取的fields是保守索引，并非全部资料；仍核对原始参数资料中未被解析的字段，不推断或遗漏已确认信息。${stage==='generation'?'按本任务已确认构图执行，信息组织只约束准确性与归属，不擅自重新设计。':'每张prompt明确商品区、尺寸标注区、辅助信息区与阅读顺序，并按内容安排留白；无需新增页面或额外模型调用。'}`;
}
