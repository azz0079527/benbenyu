import {setsProductBriefPrompt} from './sets-product-brief-prompt.mjs';
import {aplusProductBriefPrompt} from './aplus-product-brief-prompt.mjs';
import {basicBriefPrompt,normalizeBasicBrief} from './basic-product-brief.mjs';
import {platformGuidance} from './platform.mjs';
import {recognitionPrompt,normalizeRecognition} from './product-recognition.mjs';
import {isAutomaticSpec,parameterRows,parameterSection,sameMeasurement,specIdentity} from './information-plan.mjs';
export function normalizeMaterial(value){const v=typeof value==='string'?value.replace(/[\r\n\t]/g,' ').trim().slice(0,80):'';return /^(?:未填写|未填|不填写|未提供|未选择|未确认|待确认|未知|不详|__custom__)$/.test(v)?'':v;}
function clearMaterialPlaceholders(content,material){
  const placeholder='(?:未填写|未填|不填写|未提供|未选择|未确认|待确认|未知|不详)';
  const reviewIndex=content.indexOf('\n\n资料核对提醒');const end=reviewIndex<0?content.length:reviewIndex;
  content=content.slice(0,end).replace(new RegExp('((?:主体)?材质\\s*[：:]\\s*)[“"「]?'+placeholder+'[”"」]?','g'),(_match,label)=>label+material)+content.slice(end);
  return content.replace(/\n\n资料核对提醒\s*\n([\s\S]*?)(?=\n\n6[.、．]|$)/,(match,notes)=>{
    const cleaned=notes.split(/(?<=[。！？\n])/).map(sentence=>{
      if(!/材质/.test(sentence)||!new RegExp(placeholder).test(sentence))return sentence;
      if(/(?:图|标签|包装|说明书).*(?:标注|写明|显示)/.test(sentence)&&/冲突|不一致|不同|不符/.test(sentence)&&!/无可读|没有.*标注/.test(sentence))return sentence;
      if(/口径|高度|容量|重量|尺寸|型号|数量/.test(sentence))return sentence.split(/[，,；;]/).filter(clause=>!(/材质/.test(clause)&&new RegExp(placeholder).test(clause))).join('，');
      return '';
    }).join('').trim();
    return cleaned?'\n\n资料核对提醒\n'+cleaned:'';
  });
}
export function materialRecommendations(out){
  if(!Array.isArray(out.materialRecommendations))return [];
  const seen=new Set();return out.materialRecommendations.filter(v=>v&&typeof v.name==='string').map(v=>({name:normalizeMaterial(v.name),reason:typeof v.reason==='string'?v.reason.trim().slice(0,300):''})).filter(v=>v.name&&!seen.has(v.name)&&seen.add(v.name)).slice(0,5);
}
export function analyzedProductName(project,out){
  const current=String(project.product||'').trim();
  const oldAIName=project.analysisSource==='ai'&&current===project.productUnderstanding?.recognition?.product_name;
  return !current||oldAIName?String(out.product||'').trim().slice(0,120):project.product;
}
export function stripPlatformStyle(brief){
  return String(brief||'').split(/\n\n6\. 目标平台及平台风格\s*\n/)[0];
}
export function reconcilePlatformStyle(brief, previous, settings){
  const oldBrief=String(previous.brief||'');
  const oldSection=oldBrief.slice(stripPlatformStyle(oldBrief).length);
  const header=oldSection.match(/目标平台为([^，\n]+)，目标市场为([^。\n]+)。/);
  const analysisContext=previous.analysisContext||(previous.analysisSource==='ai'&&header
    ?{platform:header[1],market:header[2],language:previous.language}:null);
  const changed=['market','platform','language'].some(key=>settings[key]!==previous[key]);
  const archived=previous.archivedPlatformStyle||'';
  const matches=analysisContext&&['market','platform','language'].every(key=>settings[key]===analysisContext[key]);
  if(!changed&&(!analysisContext||matches))return {brief,analysisContext,archivedPlatformStyle:archived};
  const section=archived||brief.slice(stripPlatformStyle(brief).length);
  return {brief:stripPlatformStyle(brief)+(matches?section:''),analysisContext,archivedPlatformStyle:matches?'':section};
}
export function productBriefPrompt(project){
  if(project.kind==='sets')return setsProductBriefPrompt(project,stripPlatformStyle(project.brief));
  return aplusProductBriefPrompt(project);
}

export function setsBriefUserInput(project){
 return String(project.analysisSource==='ai'?project.analysisUserBrief||'':project.brief||'');
}

export function updateSetsUserParameters(previous,next){
 const userBrief=setsBriefUserInput(previous);
 const previousSection=previous.brief?.match(parameterSection)?.[1]||'';
 const nextSection=next.brief?.match(parameterSection)?.[1]||'';
 if(previousSection===nextSection)return userBrief;
 const rows=(value,project)=>parameterRows(value,project).filter(row=>row.fact&&isAutomaticSpec(row.key)&&(!project.multiSku||row.sku));
 const oldRows=rows(previousSection,previous),newRows=rows(nextSection,next);
 const previousLines=new Set(oldRows.map(row=>row.line)),nextLines=new Set(newRows.map(row=>row.line));
 const added=newRows.filter(row=>!previousLines.has(row.line));
 const changed=new Set([...added,...oldRows.filter(row=>!nextLines.has(row.line))].map(row=>specIdentity(row.fact)));
 if(!changed.size)return userBrief;
 const existing=userBrief.match(parameterSection)?.[1]||'';
 const kept=parameterRows(existing,next).filter(row=>!row.fact||!changed.has(specIdentity(row.fact)));
 const parameters=[...kept,...newRows.filter(row=>changed.has(specIdentity(row.fact)))].map(row=>row.line).join('\n');
 if(parameterSection.test(userBrief))return userBrief.replace(parameterSection,(_,body)=>'\n5. 具体参数\n'+(parameters||'未提供')+(body.endsWith('\n')?'\n':''));
 return parameters?userBrief.trimEnd()+'\n\n5. 具体参数\n'+parameters:userBrief;
}

function mergeSetsParameters(project,enteredSpecs,source){
 const rows=parameterRows(enteredSpecs,project);
 const other=rows.filter(row=>!isAutomaticSpec(row.key)).map(row=>row.line);
 const groups=new Map();
 const notes=Array.isArray(source?.reviewNotes)?[...source.reviewNotes]:[source?.reviewNotes??''];
 const add=(fact,priority,sku)=>{
  const key=specIdentity(fact);
  const group=groups.get(key);
  if(!group||priority>group.priority)groups.set(key,{priority,facts:[fact],sku});
  else if(priority===group.priority)group.facts.push(fact);
 };
 const chartRows=parameterRows(source?.specs,project);
 for(const row of chartRows){
  if(!isAutomaticSpec(row.key)){other.push(row.line.toUpperCase());continue;}
  if(project.multiSku&&!row.sku){notes.push('参数图中的「'+row.line+'」款式归属不明，请核对。');continue;}
  if(!row.fact){notes.push('参数图中的「'+row.line+'」数值或单位不明确，请核对。');continue;}
  add({...row.fact,value:row.fact.value.toUpperCase()},0,row.sku);
 }
 for(const row of rows){
  if(!isAutomaticSpec(row.key))continue;
  if(project.multiSku&&!row.sku){notes.push('手填资料中的「'+row.line+'」款式归属不明，请核对。');continue;}
  if(row.fact)add(row.fact,1,row.sku);
 }
 for(const sku of project.multiSku?project.skus||[]:[]){
  for(const row of parameterRows(sku.specs,{}))if(row.fact&&isAutomaticSpec(row.key)){
   add({...row.fact,skuId:sku.id},1,sku);
  }
 }
 for(const row of project.confirmedSpecs||[]){
  const sku=project.skus?.find(s=>s.id===row.skuId);
  if(row.skuId&&(!project.multiSku||!sku))continue;
  add(row,2,sku);
 }
 const lines=[];
 for(const {facts,sku} of groups.values()){
  const [fact]=facts;
  const values=new Set(facts.map(row=>sameMeasurement(row.value)));
  const label=(sku?sku.name+'：':'')+fact.label;
  if(values.size>1)notes.push(label+'有多个数值（'+[...new Set(facts.map(row=>row.value))].join('、')+'），请核对。');
  else lines.push(label+'：'+fact.value);
 }
 const specs=[...new Map([...other,...lines].reverse().map(line=>[line.toUpperCase(),line])).values()].reverse().join('\n')||'未提供';
 const hasChartReading=chartRows.some(row=>row.fact||(!isAutomaticSpec(row.key)&&/[:：]\s*(?!未提供|未知|待确认)\S/.test(row.line)));
 const missingChartNote=/^(?:暂未|未|没有)(?:收集到|获取到|识别到|提供|上传)(?:有效的?|可用的?)?参数图(?:片)?(?:信息)?[。.]?$/;
 const reviewLines=notes.flatMap(note=>typeof note==='string'?note.split(/\r?\n|(?<=。)/):[]).filter(note=>!hasChartReading||!missingChartNote.test(note.trim()));
 const reviewNotes=[...new Set(reviewLines.filter(note=>typeof note==='string'&&note.trim()).map(note=>note.trim()))].join('\n');
 return {specs,reviewNotes};
}

export async function analyzeSetsBrief(settings,project,assets,request,{onTiming,appearanceMaxEdge=2048,appearanceMedium=process.env.STUDIO_SETS_BRIEF_MEDIUM_REASONING==='1',specReasoningEffort=process.env.STUDIO_SETS_BRIEF_SPEC_REASONING_EFFORT??(process.env.STUDIO_SETS_BRIEF_SPEC_MEDIUM_REASONING==='1'?'medium':undefined)}={}){
 const specs=assets.filter(a=>project.assetPurposes?.[a.id]==='spec');
 const photos=assets.filter(a=>project.assetPurposes?.[a.id]!=='spec');
 if(!photos.length)throw Object.assign(new Error('请添加至少一张商品图。'),{status:400});
 const prior=setsBriefUserInput(project);
 const enteredSpecs=prior.match(parameterSection)?.[1]?.trim()||'';
 const brief=stripPlatformStyle(prior).replace(parameterSection,'').trim();
 const photoProject={...project,brief,assetIds:photos.map(a=>a.id)};
 const skuContext=project.multiSku?'\n多SKU商品资料：'+JSON.stringify(project.skus)+'。仅提炼共用卖点，单款参数不得当成共用。':'';
 const skuInstructions=project.multiSku?' 当前款式名：'+JSON.stringify((project.skus||[]).map(s=>s.name))+'。每条参数写成「款式名：参数名：原值」。只有原图能明确匹配到唯一款式才写入 specs，归属不明的写入 reviewNotes。':' 每条写成「参数名：原值」。';
 const appearanceTask=request(settings,productBriefPrompt(photoProject)+skuContext+'\n本次只有商品图。不得输出任何图中文字、货号、装箱规格或读数，specs 填“未提供”。',photos,6,{appearanceMaxEdge,appearanceMedium,stage:'appearance',onTiming:onTiming?((event,details)=>onTiming('appearance',event,details)):undefined});
 const sourceTask=specs.length
   ?request(settings,'这些图片都由用户标为参数图。只抄录清晰的规格文字，每行一个参数，保留单位、公差。'+skuInstructions+' 综合核对所有参数图。无法辨读的值和同一款式同一规格的所有冲突值都移入 reviewNotes，保留可辨认的原文。已读出参数时不要提示缺少参数图；没有具体问题时 reviewNotes 返回空字符串。不猜测、不换算。只返回 JSON {"specs":"参数原文或未提供","reviewNotes":""}。',specs,6,{
     stage:'spec',
     specReasoningEffort,
     onTiming:onTiming?((event,details)=>onTiming('spec',event,details)):undefined
   })
   :Promise.resolve(null);
 const [appearanceOutcome,sourceOutcome]=await Promise.allSettled([appearanceTask,sourceTask]);
 if(appearanceOutcome.status==='rejected')throw appearanceOutcome.reason;
 if(sourceOutcome.status==='rejected')throw sourceOutcome.reason;
 const appearance=appearanceOutcome.value;
 const source=sourceOutcome.value;
 if(source&&typeof source.specs!=='string')throw new Error('参数图识别结果格式无效，请重试。');
 return {...appearance,...mergeSetsParameters(project,enteredSpecs,source)};
}

export function formatProductBrief(out,material='',temperatureRange='',project={}, {legacy=false}={}){
  const structured=legacy?null:out?.product_name!==undefined?normalizeBasicBrief(out,project):normalizeRecognition(out,project,{required:project.kind==='sets'});
  if(structured)out={...out,...structured};
  const keys=['product','sellingPoints','audience','scenarios'];
  if(!out||keys.some(k=>typeof out[k]!=='string'||!out[k].trim()))throw new Error('模型未返回完整的五项商品资料，请重试。');
  const value=k=>out[k].trim().slice(0,k==='product'?120:2000);
  if(typeof out.specs!=='string')throw new Error('模型返回的参数格式无效，请重试。');
  // Optional notes are sometimes returned as null or a list. Preserve all
  // string notes without rejecting otherwise validated product parameters.
  let notes=out.reviewNotes;
  if(notes==null)notes='';
  else if(Array.isArray(notes)&&notes.every(v=>typeof v==='string'))notes=notes.filter(v=>v.trim()).join('\n');
  if(typeof notes!=='string')throw new Error('模型返回的资料核对提醒格式无效，请重试。');
  let specs=out.specs.trim().slice(0,2000)||'未提供';
  material=normalizeMaterial(material);
  if(material&&!specs.includes(material))specs=(specs==='未提供'?'':specs+'\n')+'材质：'+material;
  const reviewNotes=notes.trim().slice(0,1500);
  const brief=`1. 产品名称\n${value('product')}\n\n2. 核心卖点\n${value('sellingPoints')}\n\n3. 适用人群\n${value('audience')}\n\n4. 期望场景\n${value('scenarios')}\n\n5. 具体参数\n${specs}${reviewNotes?'\n\n资料核对提醒\n'+reviewNotes:''}`;
  const synced=syncTemperatureBrief(syncMaterialBrief(brief,material,'',{includeMaterialInSellingPoints:project.kind!=='sets'}),temperatureRange);
  const platformStyle=project.kind==='sets'&&typeof out.platformStyle==='string'?out.platformStyle.replace(/\s+/g,' ').trim().slice(0,360):'';
  const finalBrief=platformStyle&&project.platform&&project.market
    ?`${synced}\n\n6. 目标平台及平台风格\n目标平台为${project.platform}，目标市场为${project.market}。${platformStyle}`
    :synced;
  return {product:value('product'),specs:synced.match(/5\. 具体参数\n([\s\S]*?)(?=\n\n资料核对提醒|$)/)?.[1]||specs,reviewNotes:synced.match(/\n\n资料核对提醒\n([\s\S]*)$/)?.[1]||'',materialRecommendations:project.kind==='sets'&&!legacy?[]:materialRecommendations(out),brief:finalBrief,...(structured?{productUnderstanding:{version:structured.profileVersion||1,recognition:structured.recognition,sellingPointAnalysis:structured.sellingPointAnalysis,briefAtAnalysis:finalBrief}}:{})};
}
export function syncTemperatureBrief(brief,value,previous=''){
 const clean=v=>String(v||'').replace(/[\r\n\t]/g,' ').trim().slice(0,120);
 value=clean(value);previous=clean(previous);
 let content=String(brief||'');
 const marker=/((?:^|\n)5[.、．]\s*具体参数[^\n]*\n)([\s\S]*?)(?=\n\n(?:资料核对提醒|6[.、．])|$)/;
 if(!value&&!previous)return content;
 if(marker.test(content))return content.replace(marker,(_match,title,body)=>{
  const lines=body.trim().split('\n').filter(line=>!/^温度范围\s*[：:]/.test(line.trim())&&!['未提供','未填写'].includes(line.trim()));
  if(value)lines.push('温度范围：'+value);
  return title+(lines.join('\n')||'未提供');
 });
 return value?content+(content.trim()?'\n\n':'')+'5. 具体参数\n温度范围：'+value:content;
}
const sellingPointsSection=/((?:^|\n)2[.、．]\s*核心卖点[^\n]*\n)([\s\S]*?)(?=\n\n[3-6][.、．]|$)/;
const isSelectedMaterialLine=line=>/^已选材质\s*[：:]/.test(line.trim());
export function stripSelectedMaterialFromSellingPoints(brief){
  return String(brief||'').replace(sellingPointsSection,(_match,title,body)=>title+body.split('\n').filter(line=>!isSelectedMaterialLine(line)).join('\n'));
}
export function syncMaterialBrief(brief,material,previousMaterial='',{includeMaterialInSellingPoints=true}={}){
  let content=String(brief||'');
  material=normalizeMaterial(material);previousMaterial=normalizeMaterial(previousMaterial);
  if(material)content=clearMaterialPlaceholders(content,material);
  if(!includeMaterialInSellingPoints)content=stripSelectedMaterialFromSellingPoints(content);
  else content=content.replace(sellingPointsSection,(_match,title,body)=>{
    let lines=body.split('\n').filter(line=>!isSelectedMaterialLine(line));
    if(previousMaterial&&previousMaterial!==material){lines=lines.map(line=>material?line.split(previousMaterial).join(material):line.split(/([，,；;。])/).reduce((parts,part,i,all)=>{if(i%2===0&&!part.includes(previousMaterial)&&part.trim())parts.push(part+(all[i+1]||''));return parts;},[]).join(''));}
    const clean=lines.join('\n').trim();
    return title+clean+(material?'\n已选材质：'+material+'。':'');
  });
  if(previousMaterial&&previousMaterial!==material)content=content.replace(/((?:^|\n)5[.、．]\s*具体参数[^\n]*\n)([\s\S]*?)(?=\n\n(?:资料核对提醒|6[.、．])|$)/,(match,title,body)=>title+body.split('\n').map(line=>/材质|材料/.test(line)&&line.includes(previousMaterial)?(material?line.split(previousMaterial).join(material):''):line).filter(Boolean).join('\n'));
  if(previousMaterial&&previousMaterial!==material)content=content.split('\n').filter(line=>line.trim()!=='材质：'+previousMaterial).join('\n');
  if(!material)return content.replace(/((?:^|\n)5[.、．]\s*具体参数[^\n]*)(?:\n[ \t]*)?(?=\n\n(?:资料核对提醒|6[.、．])|$)/,'$1\n未提供');
  const marker=/((?:^|\n)5[.、．]\s*具体参数[^\n]*\n)([\s\S]*?)(?=\n\n(?:资料核对提醒|6[.、．])|$)/;
  if(marker.test(content))return content.replace(marker,(match,title,body)=>{const lines=body.trim().split('\n');const explicit='材质：'+material;let seen=false;body=lines.filter(line=>{if(!line.includes(material))return true;if(line.trim()===explicit&&seen)return false;seen=true;return true;}).join('\n');if(body.includes(material))return title+body;const existing=['未提供','未填写','不填写'].includes(body.trim())?'':body.trim();return title+(existing?existing+'\n':'')+explicit;});
  return content+(content.trim()?'\n\n':'')+'5. 具体参数\n材质：'+material;
}
export function visualStylePrompt(project){return `仅生成可探索的视觉方向，不重新输出商品简报。商品：${project.product}；已确认或待确认的资料：${project.brief.split(/\n\n6\. 视觉风格/)[0]}；市场：${project.market}；平台：${project.platform}；风格偏好参考：${project.style}。
${platformGuidance(project)}
视觉风格的任务是探索商品未来可以采用的视觉表达。先根据图片判断商品本身的颜色、形态、可见质感和特点，再结合卖点、人群、场景和市场提出恰好三个有实质差异的创作方向。上传图当前的背景、灯光、构图不能作为风格限制；不得仅复述原图拍摄风格。每个方向都说明为何适合该商品，并分别给出配色、光线、背景与场景、构图建议，保持商品外观和颜色一致，不改变商品本身。用户填写的风格是偏好参考；系统预设风格和上一次推荐不应锁定全部方向。所有方向均为供用户选择的创作建议，不能替用户自动选中。
每个方向是可延展到多张广告的创意母题，不是固定一张图的摄影脚本。reason 说明情绪价值与传播主题；palette 给出协调的主辅色关系，允许深浅背景变化；lighting 给出适配的光线范围；scene 提供 2–3 种相关但不同的场景可能；composition 提供整体、局部、图文编排等互补可能，不锁定商品永远放在左边或右边、不强制所有图相同机位；可提出适合该商品的少量装饰语言。不要因“整洁、克制”将所有生活痕迹、辅助图形与版式变化排除。
每个方向必须设计一个具体、可执行且不同的视觉钩子：指出第一眼聚焦的真实商品特征、用什么配色/光线/构图手法强调它，以及它与卖点的关系。例如通过杯沿高光强调轮廓，或用背景色对比突出原有杯柄颜色。钩子作为适合部分任务的关键创意，不是全套每图重复的强制效果。钩子不能只写“高级感”“吸睛”等空泛词；不能改变商品外形、比例、颜色，不能用虚假性能、认证或夸张效果吸引注意。后续策划可在同一主题下发展不同钩子与独立构图。
是否选中由界面管理；title、reason和其他字段只写实际创作内容，不加入“创作建议”“待用户选择”等流程状态。
只返回JSON：{"styleDirections":[{"title":"简短方向名称","reason":"推荐理由","visualHook":"第一眼吸引注意的具体视觉钩子与实现手法","palette":"配色","lighting":"光线","scene":"背景与场景","composition":"构图"}]}，恰好三个完整方向。`;}
export function formatStyleDirections(out){
  const fields=['title','reason','visualHook','palette','lighting','scene','composition'];
  if(!Array.isArray(out.styleDirections)||out.styleDirections.length!==3||out.styleDirections.some(d=>!d||fields.some(k=>typeof d[k]!=='string'||!d[k].trim())))throw new Error('模型未返回三个完整的可探索视觉方向，请重试。');
  const styleDirections=out.styleDirections.map((d,i)=>Object.fromEntries([['id',`direction-${i+1}`],...fields.map(k=>[k,d[k].trim().slice(0,k==='title'?100:600)])]));
  if(new Set(styleDirections.map(d=>d.title)).size!==3)throw new Error('模型返回了重复的视觉方向，请重试。');
  return styleDirections;
}
