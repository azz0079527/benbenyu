import {createHash} from 'node:crypto';
import {measurementLiterals,unconfirmedClaim,strategyClaimText} from './sets-lab-authority.mjs';
import {imagePurpose,isAutomaticSpec,specificationFacts,specIdentity,sameMeasurement} from './information-plan.mjs';
import {measurementNote} from './dimension-copy.mjs';
import {containsPurchaseAudienceLabel} from './purchase-audience-input.mjs';
import {copyMetadata,copyConflict,protectCopyCards} from './copy-provenance.mjs';

// Planning and marketing review must use the same standard for shopper-facing copy.
export function consumerCopyGuidance(language){
 if(language==='无文案')return '无文案时 headline、subheadline、paramText 全为空字符串，不设计文字区。';
 const length=/中文|汉语|華語|Chinese/i.test(language||'')?'中文主标题通常 6–12 个汉字，最多 16 字；副标题通常不超过 18 字。不为凑字数写成四字口号。':'按所选语种的自然短句表达，不套用中文字符数。';
 return '主标题只传达一个最值得记住的信息，用买家会说的话点明能从本图看出的差异或使用价值。'+length+'副标题只补充一项有依据的新信息，不换词重复主标题；没有新信息就留空。规格只进入参数文案。避免空泛赞美、内部策划术语和未经证实的功效。';
}
export const copyFields=['headline','subheadline','paramText'];
const fail=(message,status=409)=>{throw Object.assign(new Error(message),{status});};
const clean=(value,max=2000)=>typeof value==='string'?value.trim().slice(0,max):'';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function confirmedSpecs(project,card){
 const p={...project,setsCopyWorkflow:true};
 const explicit=(p.confirmedSpecs||[]).filter(s=>!s.skuId||!card||card.skuIds?.includes(s.skuId));
 const manualKeys=new Set(explicit.map(specIdentity));
 const resolved=specificationFacts(p,card);
 const disputed=new Set(resolved.conflicts.filter(s=>isAutomaticSpec(s.key)).map(specIdentity));
 const inherited=specificationFacts({...p,brief:'',analysisUserBrief:''},card).fields.filter(s=>!manualKeys.has(specIdentity(s))&&!disputed.has(specIdentity(s)));
 const known=new Set([...manualKeys,...inherited.map(specIdentity)]);
 const defaults=resolved.fields.filter(s=>isAutomaticSpec(s.key)&&!known.has(specIdentity(s)));
 return [...inherited,...explicit,...defaults];
}

export function setsInputs(value,project){
 const rows=value.confirmedSpecs??project.confirmedSpecs??[];
 if(!Array.isArray(rows)||rows.length>80)fail('已确认规格格式无效。',400);
 const specs=rows.map(s=>({label:clean(s?.label,80),value:clean(s?.value,250),skuId:s?.skuId||null}))
   .filter(s=>s.label&&s.value);
 if(specs.some(s=>s.skuId&&!project.skus?.some(sku=>sku.id===s.skuId)))fail('规格的款式不属于当前企划。',400);
 if(new Set(specs.map(specIdentity)).size!==specs.length)fail('同一款式的规格名称不能重复。',400);
 return {confirmedSpecs:specs,manualTheme:clean(value.manualTheme??project.manualTheme,250),
   userRequirements:clean(value.userRequirements??project.userRequirements,4000),
   evidenceSellingPoints:clean(value.evidenceSellingPoints??project.evidenceSellingPoints,4000),
   amazonCopyGuideline:clean(value.amazonCopyGuideline??project.amazonCopyGuideline,2000)};
}

export function planningSources(project){
 const brief=String(project.brief||'').replace(/(?:^|\n)(?:6[.、．]\s*)?(?:目标平台及平台风格|视觉风格)\s*[:：]?[ \t]*(?:\r?\n[\s\S]*)?$/,'').trim();
 return {confirmedFacts:{specifications:confirmedSpecs(project),sellingPoints:project.evidenceSellingPoints||''},
   userRequirements:project.userRequirements||'',briefReference:brief};
}

export function setsNoCopy(project,card){
 return project.language==='无文案';
}

export function setsCopyReadinessIssues(project,cards,{stage='submission',rawIndices}={}){
 if(project.kind!=='sets'||setsNoCopy(project))return [];
 return cards.flatMap((card,index)=>{
  const displayIndex=project.cards?.findIndex(c=>c.id===card.id);
  const sourceItemIndex=rawIndices?.get(card.id)??null;
  const base={cardId:card.id,taskId:card.id,displayIndex:stage==='planning'?index+1:displayIndex>=0?displayIndex+1:index+1,sourceItemIndex,title:card.title||card.name||card.id};
  const issues=[];
  if(typeof card.lockedCopy?.headline!=='string'||!card.lockedCopy.headline.trim())issues.push({...base,reason:'missing_headline',field:sourceItemIndex?'items['+(sourceItemIndex-1)+'].lockedCopy.headline':'lockedCopy.headline',fragment:card.lockedCopy?.headline??null,message:'主标题缺失：文字语种必须填写上图主标题'});
  if(stage!=='planning'){
   const conflict=copyConflict(card);
   if(conflict)issues.push({...base,...conflict,field:'prompt'});
  }
  return issues;
 });
}
export function assertSetsCopyReady(project,cards,options={}){
 const issues=setsCopyReadinessIssues(project,cards,options);
 if(issues.length)throw Object.assign(new Error('逐图文案待修正：\n'+issues.map(i=>'第'+i.displayIndex+'张「'+i.title+'」：'+i.message).join('\n')),{status:409,code:'SETS_COPY_NOT_READY',validation:{field:issues[0].field,fragment:issues[0].fragment,issues}});
}
// Remove the copy assignment only. Lighting and layout often follow on the same line.
const copyLabel='(?:主标题|副标题|标题|卖点文案|参数文案|参数原文|上图文字|画面文案|文案)';
const quotedCopy='(?:“[^”\\n]*”|「[^」\\n]*」|『[^』\\n]*』|"[^"\\n]*")';
const copyAssignment=new RegExp(
 '【?'+copyLabel+'】?[ \\t]*[:：][ \\t]*(?:'+quotedCopy+'|[^，,。；;\\n]+)'+
 '|(?:'+copyLabel+'[ \\t]*(?:准确为|为|写作|写上|使用)?|写上|写入|标注文字|排入)[ \\t]*'+quotedCopy,'g');
export function cleanCardPrompt(value){
 return String(value||'').split(/\r?\n/).map(line=>{
  const cleaned=line.replace(copyAssignment,(match,offset)=>{
   // Retain the anchor for a positioned title, but never carry its old wording.
   if(!/(?:左上|左下|右上|右下|左侧|右侧|顶部|底部|上方|下方|居中)(?:角|区域)?\s*$/.test(line.slice(0,offset)))return '';
   return /副标题/.test(match)?'副标题区':/标题/.test(match)?'标题区':'文字区';
  });
  if(cleaned===line)return line;
  return cleaned.replace(/^[ \t，,。；;]+/,'').replace(/([，,。；;])[ \t]*[，,。；;]+/g,'$1').trim();
 }).join('\n').trim();
}

export function setsCardFields(input,project){
 const copy=Object.fromEntries(copyFields.map(k=>[k,uppercaseCopyUnits(clean(input.lockedCopy?.[k]))]));
 return {...copyMetadata(input),goal:clean(input.goal||input.role,1500),factBasis:clean(input.factBasis,2000),lockedCopy:copy,
   copyLocked:false,imageConfirmed:false,imageConfirmedAt:'',confirmedJobId:''};
}

const unitLiteral=/(\d+(?:[.,]\d+)?(?:\s*(?:±|~|～|—|–|至|-)\s*\d+(?:[.,]\d+)?)?\s*)(ml|mm|cm|kg|g|l)(?![A-Za-z])/gi;
const uppercaseCopyUnits=value=>value.replace(unitLiteral,(_,quantity,unit)=>quantity+unit.toUpperCase());
const comparableSpecLine=value=>value.replace(unitLiteral,(_,quantity,unit)=>quantity.trimEnd()+unit.toUpperCase());
const normalizeUnits=value=>String(value??'').replace(unitLiteral,(_,quantity,unit)=>quantity+(unit.toLowerCase()==='l'?'L':unit.toLowerCase()));
const setsMeasurements=value=>measurementLiterals(normalizeUnits(value));

// Ordinary cards can contain manual copy. Compare only quantities for which
// this selection has a confirmed measurement, never camera or scene notes.
function checkMarketingMeasurements(specs,values){
 const confirmed=specs.flatMap(s=>setsMeasurements(s.value)).map(sameMeasurement);
 const groups=[/(?:ML|L|升)$/,/(?:KG|G|克|公斤)$/,/(?:MM|CM|毫米|厘米)$/,/(?:℃|°|度)$/];
 for(const value of setsMeasurements(values.join('\n'))){
  const literal=sameMeasurement(value);
  const group=groups.find(pattern=>pattern.test(literal));
  if(group&&confirmed.some(n=>group.test(n))&&!confirmed.includes(literal)){
   fail('本图含未确认规格「'+value+'」，请核对规格和文案。',400);
  }
 }
}

function usedSpecs(project,card){
 const values=[card.goal,card.description,card.prompt,card.factBasis,...Object.values(card.lockedCopy||{})].join('\n');
 return confirmedSpecs(project,card).filter(s=>normalizeUnits(values).includes(normalizeUnits(s.value)));
}

export function canonicalSetsCopy(copy){
 return Object.fromEntries(copyFields.map(key=>[key,uppercaseCopyUnits(copy[key])]));
}

export function setsCopy(project,card){
 assertSetsCopyReady(project,[card]);
 const copy=setsNoCopy(project)?Object.fromEntries(copyFields.map(k=>[k,''])):card.lockedCopy;
 if(!copy||copyFields.some(k=>typeof copy[k]!=='string'))fail('请先核对逐张文案。',400);
 if(setsNoCopy(project,card)&&Object.values(copy).some(Boolean))fail('本图要求无上图文案。',400);
 const specs=confirmedSpecs(project,card);
 const isSpecification=imagePurpose(card)==='specification';
 const copyValues=Object.values(copy);
 if(project.kind==='sets'&&!isSpecification)checkMarketingMeasurements(specs,copyValues);
 if(project.kind==='sets'&&containsPurchaseAudienceLabel(card.title,card.cateName,card.description,card.prompt,...copyValues))fail('请将画面和文案中的人群标签改为具体表达。',400);
 if(isSpecification){
  const literalSpecs=new Set(specs.flatMap(s=>setsMeasurements(s.value)).map(sameMeasurement));
  const unconfirmed=setsMeasurements(copyValues.join('\n')).find(n=>!literalSpecs.has(sameMeasurement(n)));
  if(unconfirmed)fail('本图含未确认规格「'+unconfirmed+'」，请核对规格和文案。',400);
  if(copyValues.some(v=>/(?:容量|规格|重量|高度|口径|净重|耐温)\s*[:：]?\s*\d+(?:\.\d+)?(?=\s|$)/.test(v)&&!setsMeasurements(v).length&&!specs.some(s=>v.includes(s.value))))fail('本图含未确认规格，请核对规格和文案。',400);
 }
 const content=[card.description,cleanCardPrompt(card.prompt),...copyValues].join('\n');
 if(unconfirmedClaim(strategyClaimText(content),{setsConfirmation:specs.map(s=>s.value).join('\n'),material:project.evidenceSellingPoints}))fail('本图含未经确认的商品宣称。',400);
 const canonicalCopy=canonicalSetsCopy(copy);
 if(isSpecification){
  const allowedLines=new Set(specs.flatMap(s=>[s.value,s.label+'：'+s.value,s.label+': '+s.value]).map(comparableSpecLine));
  if(specs.length)allowedLines.add(measurementNote);
  if(canonicalCopy.paramText.split('\n').map(s=>s.trim()).filter(Boolean).some(s=>!allowedLines.has(comparableSpecLine(s))))fail('参数文案须逐行使用已确认规格原文。',400);
  if(!setsNoCopy(project,card)&&!copy.paramText)fail('规格卡待确认，请补充已确认规格原文。');
 }
 return canonicalCopy;
}

export function lockedExecutionKey(project,card){
 return hash([card.id,card.lockedCopy,card.prompt,card.description,card.referenceAssetIds,
   card.skuIds,card.size,card.outputKind,card.imgNum,card.typeId,card.cateName,card.title,card.model,
   project.language,project.platform,setsNoCopy(project,card),usedSpecs(project,card)]);
}

export function reconcileSetsCards(project,previous){
 return protectCopyCards(project.cards,previous).map(card=>{
  const old=previous.cards?.find(c=>c.id===card.id);
  if(!old?.copyLocked||lockedExecutionKey(previous,old)!==lockedExecutionKey(project,card))return card;
  return {...card,copyLocked:true,imageConfirmed:old.imageConfirmed===true,imageConfirmedAt:old.imageConfirmedAt||'',confirmedJobId:old.confirmedJobId||''};
 });
}

function legacyCopyMatches(project,card,job){
 if(job.execution?.lockKey||!job.task||job.size!==card.size||project.restoredBatchId===job.batchId)return false;
 const evidence=job.task.prompt||'';
 const legacy={};
 for(const line of evidence.split(/\r?\n|[；;]/)){
  const m=line.trim().match(/^(主标题|副标题|参数文案|参数原文)[：:]\s*(.+)$/);
  if(m){const field=m[1]==='主标题'?'headline':m[1]==='副标题'?'subheadline':'paramText';if(legacy[field])return false;legacy[field]=m[2].trim();}
 }
 if(!Object.keys(legacy).length||copyFields.some(k=>(legacy[k]||'')!==card.lockedCopy?.[k]))return false;
 if(cleanCardPrompt(evidence)!==cleanCardPrompt(card.prompt)||JSON.stringify(job.assetIds)!==JSON.stringify(card.referenceAssetIds))return false;
 const measurements=new Set(confirmedSpecs(project,card).flatMap(s=>setsMeasurements(s.value)));
 return setsMeasurements(job.prompt).every(n=>measurements.has(n));
}

export function matchingSetsJobs(project,card,jobs){
 const key=lockedExecutionKey(project,card);
 return jobs.filter(job=>job.cardId===card.id&&!job.textEdit&&(
   (job.projectId===project.id&&legacyCopyMatches(project,card,job))||
   ((job.projectId===project.id||job.batchId===project.restoredBatchId)&&job.execution?.lockKey===key)
 ));
}

export function setsGate(project,cards){
 assertSetsCopyReady(project,cards);
 if(project.setsPlanNeedsReview)fail('套图方案待更新，请按当前商品资料和人群重新策划。');
 for(const card of cards){
  if(!card.copyLocked)fail('请先核对并锁定本图文案。');
  setsCopy(project,card);
 }
}

