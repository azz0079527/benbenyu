import {strategyInputKey} from './creative-strategy.mjs';
import {parameterRows,parameterSection,specificationFacts,specIdentity,specificationKey} from './information-plan.mjs';
import {purchaseAudienceGuidance,audienceOutputGuidance} from './purchase-audience-input.mjs';
import {confirmedSpecs} from './sets-copy.mjs';

const sellingSection=/(?:^|\n)[ \t]*(?:2\s*[.、．][ \t]*)?核心卖点[ \t]*[:：]?[ \t]*\r?\n([\s\S]*?)(?=\n[ \t]*(?:[3-6]\s*[.、．]|适用人群|期望场景|具体参数|资料核对提醒)|$)/;
const tentative=/^未提供$|待核对|待确认|不详|未验证|^[ \t]*(?:建议|推测|可能)[:：]/;
const amount=String.raw`[+\-−]?[0-9０-９]+(?:[.,．，][0-9０-９]+)?`;
const unit=String.raw`(?:毫米|厘米|公分|公尺|英寸|毫升|千克|公斤|毫克|微克|平方米|立方厘米|克|升|米|°[CF]|℃|℉|μm|mm|cm|kg|mg|g|mL|L|m|W|V|mAh|Ah|dB|%|ＭＭ|ｍｍ|ＣＭ|ｃｍ|ＫＧ|ｋｇ|ＭＧ|ｍｇ|Ｇ|ｇ|ＭＬ|ｍｌ|Ｌ|ｌ|％)(?![A-Za-zＡ-Ｚａ-ｚ])`;
const connector=String.raw`\s*(?:±|\+\s*/\s*-|[~～—–−×xX-]|至|到)\s*`;
const measurement=String.raw`${amount}(?:\s*${unit})?(?:${connector}${amount}(?:\s*${unit})?)*`;
const numberSequence=new RegExp(measurement,'gi');
const hasUnit=new RegExp(unit,'i');
const labeledMeasurement=new RegExp(String.raw`(重量|净重|毛重|口径|底径|直径|尺寸|容量|高度|长度|宽度|厚度|深度|温度范围|耐温范围|额定功率|电压)\s*(?:[：:]|为|约为|约|仅|是)?\s*(${measurement})`,'gi');
const clauseSeparator=/[，,、；;\n]/;
function measurements(text){
 const ordinary=[...text.matchAll(numberSequence)].map(match=>match[0]).filter(value=>hasUnit.test(value));
 const labeled=[...text.matchAll(labeledMeasurement)].map(match=>match[2]);
 return [...new Set([...ordinary,...labeled])];
}

function skuInClause(clause,skus){
 const hits=skus.flatMap(sku=>{
  if(!sku.name)return [];
  const positions=[];
  for(let start=clause.indexOf(sku.name);start!==-1;start=clause.indexOf(sku.name,start+1)){
   positions.push({id:sku.id,start,end:start+sku.name.length});
  }
  return positions;
 });
 const ids=new Set(hits.filter(hit=>!hits.some(other=>other.start<=hit.start&&other.end>=hit.end&&
  other.end-other.start>hit.end-hit.start)).map(hit=>hit.id));
 return ids.size===1?[...ids][0]:null;
}

function changedSpecLiteral(text,allowed,records,skus){
 for(const match of text.matchAll(labeledMeasurement)){
  const [,label,literal]=match;
  const before=text.slice(0,match.index).split(clauseSeparator).at(-1);
  const after=text.slice(match.index+match[0].length).split(clauseSeparator)[0];
  const skuId=skuInClause(before+match[0]+after,skus);
  const field=specificationKey(label);
  if(!records.some(row=>row.field===field&&(!skuId||row.skuId===skuId)&&row.literals.includes(literal)))return literal;
 }
 return measurements(text).find(literal=>!allowed.has(literal));
}

// Filter a request-only copy; the saved brief remains available to later stages.
function strategyBrief(brief){
 const heading=/^[ \t]*(?:#{1,6}[ \t]*)?(?:\d+[.、．][ \t]*)?(产品名称|核心卖点|适用人群(?:[ \t\\/]*建议)?|期望场景(?:[ \t]*建议)?|具体参数|资料核对提醒|目标平台及平台风格)[ \t]*[:：]?[ \t]*$/;
 let excluded=false;
 return String(brief||'').split(/(?<=\n)/).filter(line=>{
  const content=line.replace(/\r?\n$/,'');
  const title=content.match(heading)?.[1];
  if(title)excluded=title.startsWith('适用人群')||title==='目标平台及平台风格';
  else if(/^[ \t]*(?:#{1,6}[ \t]*)?\d+[.、．][ \t]*\S/.test(content))excluded=false;
  return !excluded;
 }).join('');
}

export function setsPurchaseStrategyInput(project){
 const brief=strategyBrief(project.brief);
 const selling=brief.match(sellingSection)?.[1]??(project.analysisSource!=='ai'&&!parameterSection.test(brief)?brief:'');
 const sellers=selling.split(/[\r\n；;。]/).map(line=>line.trim()).filter(line=>line&&!tentative.test(line));
 const specificationRows=parameterRows(brief.match(parameterSection)?.[1],project);
 const conflicts=new Set(specificationFacts(project).conflicts.map(specIdentity));
 const usableRows=specificationRows.filter(row=>row.line&&!tentative.test(row.line)&&!conflicts.has(specIdentity({key:row.key,skuId:row.sku?.id})));
 const specs=usableRows.map(row=>row.line);
 const structuredRows=confirmedSpecs(project);
 const structuredSpecs=structuredRows.map(row=>{
  const sku=project.skus?.find(s=>s.id===row.skuId);
  return (sku?sku.name+'：':'')+row.label+'：'+row.value;
 });
 const factSpecs=[...specs,...structuredSpecs];
 const allowed=new Set(factSpecs.flatMap(measurements));
 const specRecords=[
  ...usableRows.map(row=>({field:row.key,skuId:row.sku?.id||'',skuName:row.sku?.name||'',literals:measurements(row.fact?.value??row.line)})),
  ...structuredRows.map(row=>({field:specificationKey(row.label),skuId:row.skuId||'',skuName:project.skus?.find(s=>s.id===row.skuId)?.name||'',literals:measurements(row.label+'：'+row.value)})),
 ];
 const skus=project.multiSku?project.skus||[]:[];
 const sellingHasValidSpecs=text=>!allowed.size||!changedSpecLiteral(text,allowed,specRecords,skus);
 const lines=[...sellers.filter(sellingHasValidSpecs),...specs];
 // Handwritten projects can already hold explicit facts separately from the brief.
 if(!lines.length)lines.push(...[project.evidenceSellingPoints,...structuredSpecs].filter(Boolean));
 const basis=[...new Set(lines)].map((text,i)=>({id:'basis-'+(i+1),text}));
 if(!allowed.size)for(const value of basis.flatMap(row=>measurements(row.text)))allowed.add(value);
 const hasPrice=[...basis.map(row=>row.text),project.userRequirements||''].some(text=>/(?:[￥¥]\s*\d|\d[\d.,]*\s*(?:元|人民币)|(?:售价|价格|标价|零售价)\s*[:：]\s*\d)/.test(text));
 return {brief,basis,allowed,hasPrice,specRecords,structuredSpecs:structuredSpecs.filter(text=>!specs.includes(text))};
}

function strategyBriefReferences(input){
 const additions=new Map(),unplaced=[];
 for(const row of input.basis){
  const at=input.brief.indexOf(row.text);
  if(at===-1){
   unplaced.push(row);
   continue;
  }
  additions.set(at,[...(additions.get(at)||[]),row.id]);
 }
 let brief=input.brief;
 for(const [at,ids] of [...additions].sort((a,b)=>b[0]-a[0])){
  brief=brief.slice(0,at)+'【'+ids.join('、')+'】'+brief.slice(at);
 }
 return {brief,unplaced};
}

export function setsPurchaseStrategyPrompt(project,input){
 const references=strategyBriefReferences(input);
 return `本次只生成电商套图策略文案。目标是帮助商家选择消费者为什么买。商品：${project.product}。市场：${project.market}。平台：${project.platform}。语种：${project.language}。
策略用商品简报（引用编号仅用于本次请求）：${JSON.stringify(references.brief)}
${references.unplaced.length?'未写入简报的可引用原文：'+JSON.stringify(references.unplaced):''}
${input.structuredSpecs.length?'其他已提供规格文字：'+JSON.stringify(input.structuredSpecs):''}
${project.userRequirements?'用户要求：'+JSON.stringify(project.userRequirements):''}
${project.manualTheme?'已指定传播主题：'+JSON.stringify(project.manualTheme):'用户未指定传播主题，可在输出中提出推荐传播主题。'}
外观图只核对简报所述的可见特征，不另写商品观察，不从图片推测未知规格或性能。待核对、冲突和推测均不能作为已经证实的事实。规格如需写出，逐字保留原值、单位、空格和公差，禁止换算、简写、舍入或补充数值。
${purchaseAudienceGuidance(project,'strategy')||'用户未选购买人群，本轮不设人群约束。'}
用户已选人群是本轮唯一的人群选择；未选时不设人群约束。主人群决定沟通对象和语气，次人群只补充同一套表达。简报中的场景建议仅供参考使用情境和语气，不能预先规定画面。商家可见的策略说明可以保留已选人群名称。${audienceOutputGuidance}
给出 2–3 个实质不同的购买理由。每个方向回答“在什么情况下，哪项事实会改变选择”。只换人群称呼、场景或形容词仍是同一理由，须合并。每个方向只写一句购买动机、依据引用、使用情境和取舍。basis 只填简报中标注的原文引用编号；补充原文使用其自带编号，至少一项。不设计画面，不写逐图任务，不单独列观察或画面评估。
推荐一个已列方向。先模拟买家在两款满足基本需求的同类商品之间选款，比较各方向所引用的证据能否让买家改变选择。推荐理由写清买家在比较哪两类可合理设想的选项、哪条商品证据会改变选择、这种取舍在什么需求下成立。若某项品类共性仅能说明符合基本要求，不能只因它更容易表述就优先推荐；若该共性在本次比较的选项间确实能决定取舍，说明具体比较条件。证据不足以判断哪个方向更可能影响选择时，给出有条件的暂推荐，并指出哪项待验证的买家需求会改变推荐。不得捏造竞品数据或买家反馈。动机和推荐均为假设。给出传播主题，有指定主题则逐字沿用。待验证事项只写会影响方向取舍的疑点，并说清会改变哪个购买理由的适用性；没有就返回空数组。略去不影响方向选择的实拍光线、材质性能和温度使用边界；没有价格依据时不列价格接受度。不要扩展商品功效、认证或价格承诺。
每条待验证事项必须含 text 疑点、directionIds 受影响的方向编号列表、impact 答案相反时会怎样改变购买理由的适用性。方向编号只能来自本次方向。仅标注编号不代表事项与取舍有关，仍须遵守上面的内容边界。
只返回 JSON：{"creativeStrategy":{"directions":[{"id":"a","motivation":"一句购买动机","basis":["basis-1"],"occasion":"使用情境","tradeoff":"取舍"}],"selectedId":"a","selectionReason":"推荐理由","theme":"传播主题","uncertainties":[{"text":"影响方向选择的疑点","directionIds":["a"],"impact":"答案相反时，这个购买理由将如何不适用"}]}}。`;
}

export function normalizeSetsPurchaseStrategy(raw,project,input){
 const fail=message=>{throw Object.assign(new Error(message+'。请重试。'),{status:400});};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('策略文案格式校验失败，模型未返回购买动机');
 const skus=project.multiSku?project.skus||[]:[];
 const checkText=(value,label,max)=>{
  if(typeof value!=='string'||!value.trim())fail(label+'缺失或为空');
  if(value.length>max)fail(label+'超过 '+max+' 字');
  const changed=changedSpecLiteral(value,input.allowed,input.specRecords,skus);
  if(changed)fail(label+'的规格原值校验失败，「'+changed+'」与输入不符，请保留原值、单位和公差');
  return value.trim();
 };
 if(!Array.isArray(raw.directions)||raw.directions.length<2||raw.directions.length>3){
  fail('购买动机数量校验失败，应有 2–3 个方向，本次返回 '+(Array.isArray(raw.directions)?raw.directions.length:0)+' 个');
 }
 const basisById=new Map(input.basis.map(row=>[row.id,row.text]));
 const ids=new Set(),motivations=new Set();
 const directions=raw.directions.map((row,i)=>{
  const label='第 '+(i+1)+' 个方向';
  if(typeof row?.id!=='string'||!row.id.trim()||row.id.length>60||ids.has(row.id))fail(label+'的编号缺失、无效或重复');
  ids.add(row.id);
  const motivation=checkText(row.motivation,label+'的购买动机',250);
  const key=motivation.replace(/[\s\p{P}]/gu,'');
  if(motivations.has(key))fail(label+'的购买动机与前面的方向重复');
  motivations.add(key);
  if(!Array.isArray(row.basis)||!row.basis.length)fail(label+'缺少商品依据');
  const invalid=row.basis.findIndex(id=>!basisById.has(id));
  if(invalid!==-1)fail(label+'的第 '+(invalid+1)+' 条依据引用了无效的简报来源编号');
  const basis=[...new Set(row.basis.map(id=>basisById.get(id)))];
  return {id:row.id,motivation,basis,occasion:checkText(row.occasion,label+'的使用情境',600),tradeoff:checkText(row.tradeoff,label+'的取舍',600)};
 });
 if(!ids.has(raw.selectedId))fail('模型推荐的方向缺失或与返回的方向不匹配');
 const selectionReason=checkText(raw.selectionReason,'推荐理由',600);
 const theme=checkText(raw.theme,'传播主题',250);
 if(!Array.isArray(raw.uncertainties))fail('待验证事项格式校验失败，应返回列表');
 const uncertainties=raw.uncertainties.flatMap(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||!Array.isArray(row.directionIds)||
   !row.directionIds.length||row.directionIds.some(id=>!ids.has(id)))return [];
  if([row.text,row.impact].some(value=>typeof value!=='string'||!value.trim()||value.length>600||
   changedSpecLiteral(value,input.allowed,input.specRecords,skus)))return [];
  if(!input.hasPrice&&/(?:价格接受|溢价|支付意愿|愿意.{0,12}(?:支付|花费|付钱))/.test(row.text+' '+row.impact))return [];
  return [{text:row.text.trim(),directionIds:[...new Set(row.directionIds)],impact:row.impact.trim()}];
 });
 return {version:2,status:'hypothesis',inputKey:strategyInputKey(project),directions,selectedId:raw.selectedId,selectionReason,theme,uncertainties};
}
