import {planningSources,setsCardFields,setsCopy,cleanCardPrompt} from './sets-copy.mjs';
import {commercePlanningGuidance} from './commerce-planning.mjs';
import {strategyExecutionGuidance} from './creative-strategy.mjs';
import {directionPlanningInput,directionPlanningRules} from '../public/visual-directions.js';
import {platformGuidance} from './platform.mjs';
import {containsPurchaseAudienceLabel} from './purchase-audience-input.mjs';
import {planningAudienceGuidance} from './sets-planning-audience.mjs';
import {planningVisualInput} from './sets-planning-reference.mjs';
export function isMarketingTask(c){
 if(c.typeId==='custom')return false;
 return ['poster','hero-detail'].includes(c.typeId)||/营销主图|营销海报|主视觉海报|首屏视觉/.test(c.cateName||'');
}
export function mayReviewMarketing(p){
 if(p.kind!=='sets')return false;
 if(!p.planningMode||p.planningMode==='smart'||p.planningMode==='category')return true;
 if(p.freeTypes!==undefined)return p.freeTypes.some(t=>['poster','hero-detail'].includes(t.typeId));
 return (p.directionCounts?.poster||0)>0;
}
export function marketingAssets(project,plan,cardId){
 const assets=new Set(plan.cards.filter(c=>isMarketingTask(c)&&(!cardId||c.id===cardId)).flatMap(c=>c.referenceAssetIds||[]));
 return project.assetIds.filter(id=>assets.has(id)&&project.assetPurposes?.[id]!=='spec');
}
export function marketingReviewPrompt(p,plan,{cardId,improve=false}={}){
 const tasks=plan.cards.filter(c=>isMarketingTask(c)&&(!cardId||c.id===cardId));
 if(!tasks.length)return '';
 if(p.setsCopyWorkflow){
  const assets=marketingAssets(p,plan,cardId);
  const {confirmedFacts,userRequirements}=planningSources(p);
  const others=plan.cards.filter(c=>!tasks.includes(c)).map(c=>({goal:c.goal||c.role,copy:c.lockedCopy}));
  const targets=tasks.map(c=>({id:c.id,goal:c.goal||c.role,composition:c.description,prompt:c.prompt,copy:c.lockedCopy,locked:c.copyLocked===true,skuIds:c.skuIds,refs:(c.referenceAssetIds||[]).map(id=>assets.indexOf(id)+1).filter(n=>n>0)}));
  return '你是电商营销画面审核。仅复核目标卡。草稿可调整构图和文案；已锁定卡仅调整主标题和副标题。已锁定卡的参数文案保持原样。保持确认规格原文和款式归属。改写独立文案时：主标题只传达一个最值得记住的信息，使用自然、具体的消费者语言。通常 6–12 个汉字；确实需要时可略长，但不要把两句卖点拼成一行，也不要超过 16 个字。不要为了凑字数省略必要含义，也不要为了缩短一律写成四字口号。不要把商品名称、外观特点、使用场景和情绪利益串成一句。副标题只补充一项有依据且主标题尚未出现的新信息，不解释或换词重复主标题；主标题已经写过的部位、颜色或卖点用词，副标题不得换修饰后再写一遍。例如主标题已写「淡紫杯脚」，副标题不要再写「低饱和紫脚」；若只有配色是新信息就只写配色，写不出新信息则留空。副标题通常不超过 18 个字。规格只进入参数文案。避免空泛赞美、内部策划术语和未经证实的功效。'+planningAudienceGuidance(p)+'\n'+directionPlanningRules+'\n'+JSON.stringify({confirmedFacts,userRequirements,...planningVisualInput(p),market:p.market,platform:p.platform,language:p.language,others,targets})+'\n只返回 JSON {items:[{id,status:pass或rewrite,reason,headline,subheadline,paramText,description,prompt}]}。待审核任务必须逐项返回。headline、subheadline、paramText 是独立文案的返回位置，由程序写入 lockedCopy；文案原文只在这三个字段返回。prompt 描述画面，涉及文字时只描述文字区位置、层级和排版，不重复文案原文。';
 }
 return `你是电商营销画面审核。检查且仅修改下列营销任务；一次完成判断与必要的完整重写，不输出候选、不增加任务或再次审核。不是审核已经生成的图片。
${improve?'用户要求改进此营销图：保留商品、庆祝等有效主题和明确偏好，重新设计视觉表达；原AI方案中的浅色桌面、直立摆拍、摆位、占比和文字位置只是可替换的旧执行手法，不是用户要求。':'先检查再决定是否重写，已有效的方案保持原文。'}
审核标准：遮去标题，画面是否仍能表达具体主题与商品特色？是否只是浅色台面上直立商品加一句情绪标题？与已有场景图相比是否只有景别、标题或道具变化？若主题只存在于文案，或营销与场景的核心画面关系重复，必须标为rewrite，完整重写该图description和prompt；不能只左右换位、改标题或加一句“更有营销感”。允许有依据的主题色、布光、视觉环境或图形关系形成吸引力，不要求气泡、薄纱、倾斜、悬浮或固定紫色背景。实物轮廓、比例、原色、透明度与真实接触关系必须保留。用户明确空杯、白底、无文案等要求优先，不能为创意强行更改。
先在内部区分用户明确偏好与历史AI示例。整套方向可延续主题与字体，但旧背景、机位、布光和摆位不锁定本张方案。若通过则status为pass，description和prompt逐字返回原文；若重写则status为rewrite，输出独立完整方案，删除旧方案中冲突的构图与颜色限制，不追加补丁。reason用一两句说明画面依据；不得虚称检查过成图。
${commercePlanningGuidance(p,{stage:'task'})}
${strategyExecutionGuidance({...p,creativeStrategy:plan.creativeStrategy||p.creativeStrategy})}
${platformGuidance(p)}
语种：${p.language}。无文案时不添加标题、文字或参数标注。用户视觉风格输入：${JSON.stringify(directionPlanningInput(p))}
${directionPlanningRules}
整套主题与旧方案仅作可延续的创意资料：${plan.globalVisualDirection||''}
其他任务仅用于检查分工，不修改：${JSON.stringify(plan.cards.filter(c=>!tasks.includes(c)).map(c=>({title:c.title,cateName:c.cateName,description:c.description||c.role,prompt:c.prompt})))}
本次图像输入沿用商品总素材顺序：${JSON.stringify(p.assetIds.map((id,i)=>({number:i+1,id,purpose:p.assetPurposes?.[id]||'product'})))}。各任务的prompt使用各自referenceAssetIds发送顺序编号（参考图1从该任务首张开始），不得混用总素材编号，不改变参考图映射。
待审核任务：${JSON.stringify(tasks.map(c=>({id:c.id,title:c.title,cateName:c.cateName,description:c.description||c.role,prompt:c.prompt,skuIds:c.skuIds,referenceAssetIds:c.referenceAssetIds})))}
只返回JSON：{"items":[{"id":"原任务ID","status":"pass或rewrite","reason":"具体画面判断依据","description":"完整任务目的与构图","prompt":"完整独立生成提示词"}]}。必须逐项返回全部待审核任务，不返回其他任务。`;
}
export function applyMarketingReview(plan,out,{cardId,project}={}){
 const targets=plan.cards.filter(c=>isMarketingTask(c)&&(!cardId||c.id===cardId));
 const fail=()=>{throw Object.assign(Error('营销方案检查返回不完整，原方案保留，请重试。'),{status:400});};
 if(!Array.isArray(out?.items)||out.items.length!==targets.length)fail();
 const seen=new Set(),changes=new Map(),checks=[];
 for(const item of out.items){
  const original=targets.find(c=>c.id===item.id);
  if(!original||seen.has(item.id)||!['pass','rewrite'].includes(item.status)||typeof item.reason!=='string'||!item.reason.trim()||item.reason.length>800)fail();
  seen.add(item.id);
  if(item.status==='rewrite'&&project?.setsCopyWorkflow){
   const locked=original.copyLocked===true;
   if(['headline','subheadline'].some(k=>typeof item[k]!=='string'||item[k].length>2000))fail();
   if(!locked&&[item.description,item.prompt,item.paramText].some(v=>typeof v!=='string'))fail();
   if(locked&&item.paramText!==undefined&&item.paramText!==original.lockedCopy.paramText)fail();
   const copy={headline:item.headline,subheadline:item.subheadline,paramText:locked?original.lockedCopy.paramText:item.paramText};
   const next={...original,...(!locked?{description:item.description.trim(),prompt:cleanCardPrompt(item.prompt)}:{})};
   if(containsPurchaseAudienceLabel(next.description,next.prompt,...Object.values(copy)))fail();
   next.lockedCopy=copy;
   if(locked||copy.paramText||!['specs','specs-detail'].includes(next.typeId))next.lockedCopy=setsCopy(project,next);
   if(JSON.stringify(next)!==JSON.stringify(original))changes.set(item.id,{...next,...setsCardFields(next,project)});
  }else if(item.status==='rewrite'){
   if(typeof item.description!=='string'||!item.description.trim()||item.description.length>1500||typeof item.prompt!=='string'||!item.prompt.trim()||item.prompt.length>10000||item.prompt.trim()===original.prompt.trim())fail();
   changes.set(item.id,{...original,description:item.description.trim(),role:item.description.trim(),prompt:item.prompt.trim()});
  }
  checks.push({cardId:item.id,status:item.status,reason:item.reason.trim()});
 }
 return {...plan,cards:plan.cards.map(c=>changes.get(c.id)||c),marketingReview:{checkedAt:new Date().toISOString(),checks}};
}
