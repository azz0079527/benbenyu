const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export const labFacts=p=>({setsConfirmation:p.setsConfirmation||'',material:p.material||'',temperatureRange:p.temperatureRange||''});
// Only successful parameter-image analysis calls this helper; arbitrary brief/specs
// fields and unselected recommendations never become confirmed facts.
export function confirmRecognizedParameters(p,specs){
 if(!(p.assetIds||[]).some(id=>p.assetPurposes?.[id]==='spec'))return p.setsConfirmation||'';
 const lines=String(specs||'').split(/[\n；;]/).map(v=>v.trim().replace(/^(?:参数图待确认|已确认)[：:]\s*/,''));
 const recognized=lines.filter(v=>v&&!/^(?:未提供|未填写|未知|图片清晰可读参数)/.test(v)&&!/待确认|待核对|看不清|不清晰|无法识别|冲突|建议|推荐/.test(v));
 return [...new Set([...String(p.setsConfirmation||'').split('\n').filter(Boolean),...recognized])].join('\n');
}
// Keep the whole literal (including tolerance and unit); 470ml never authorizes 470g.
export const numberLiterals=text=>String(text||'').match(/\d+(?:[.,]\d+)?(?:\s*(?:±|~|～|—|–|至|-)\s*\d+(?:[.,]\d+)?)?\s*(?:毫米|厘米|毫升|千克|公斤|克|升|度|mm|cm|ml|mL|kg|[gL℃°%]|小时|分钟|件|个)?/g)?.map(s=>s.trim())||[];
export function unsupportedNumber(value,p){
 const allowed=new Set(numberLiterals(Object.values(labFacts(p)).join('\n')));
 return numberLiterals(value).some(n=>!allowed.has(n));
}
// Explicit factual claims require confirmation even when they contain no digits.
// This conservative vocabulary supplements numeric validation; it is not a general semantic proof.
export function unconfirmedClaim(value,p){
 const facts=Object.values(labFacts(p)).join('\n');
 const chinese=['高硼硅','无铅','食品级','耐高温','防爆','无毒'].find(term=>String(value||'').includes(term)&&!facts.includes(term));
 if(chinese)return chinese;
 for(const pattern of [/\bborosilicate\b/i,/\blead[ -]free\b/i,/\bfood[ -]grade\b/i,/\bheat[ -]resistant\b/i,/\bnon[ -]toxic\b/i]){
  const claim=String(value||'').match(pattern)?.[0];if(claim&&!facts.toLowerCase().includes(claim.toLowerCase()))return claim;
 }
}
export function labCopy(c,p){
 if(!c.lockedCopy||['headline','sellingLine','paramText'].some(k=>typeof c.lockedCopy[k]!=='string'))fail(400,'每张图需要完整的锁定文案字段，请先重新策划或补齐文案。');
 if((c.typeId==='white'||p.language==='无文案')&&Object.values(c.lockedCopy).some(Boolean))fail(400,'白底图和无文案模式的三个文案字段必须留空。');
 if(Object.values(c.lockedCopy).some(v=>unsupportedNumber(v,p)))fail(400,'锁定文案含未确认的数值，请先补充确认事实或删除该数值。');
 if(unconfirmedClaim(Object.values(c.lockedCopy).join('\n'),p))fail(400,'锁定文案含未确认的材质或性能宣称，请先核对确认资料。');
 return c.lockedCopy;
}
export function changedFactsUsed(old,p,c){
 const before=Object.values(labFacts(old)).join('\n'),after=Object.values(labFacts(p)).join('\n');
 if(before===after)return false;
 const removed=numberLiterals(before).filter(n=>!numberLiterals(after).includes(n));
 const text=[c.description,c.prompt,old.globalVisualDirection,old.style,...Object.values(c.lockedCopy||{})].join('\n');
 if(removed.some(n=>numberLiterals(text).includes(n)))return true;
 if(['material','temperatureRange'].some(k=>old[k]!==p[k]&&old[k]&&text.includes(old[k])))return true;
 // Non-numeric confirmation edits need a fresh confirmation when no numeric item identifies the scope.
 return !removed.length&&String(old.setsConfirmation||'')!==String(p.setsConfirmation||'')&&
  String(old.setsConfirmation||'').split(/[\n；;。]/).filter(Boolean).some(s=>!String(p.setsConfirmation||'').includes(s)&&text.includes(s));
}
export function compileLabExecution(p,c){
 if(c.copyNeedsRefresh)fail(409,'确认资料已变更，请先刷新文案，按新确认栏核对后重新锁定；主图须重新生成并确认。');
 const copy=labCopy(c,p);
 if(!c.copyLocked)fail(400,'请先逐张锁定文案。');
 // Only facts used by this card enter its execution. Unrelated parameter edits do not change its prompt.
 const text=[c.description,...Object.values(copy)].join('\n');
 const executionText=[text,p.globalVisualDirection,p.style].join('\n');
 if(unconfirmedClaim(executionText,p))fail(409,'本图方案含未确认的材质或性能宣称，请刷新方案与文案。');
 // Composition ratios and positions are not product measurements.
 const measurements=numberLiterals(executionText).filter(n=>/(?:mm|cm|ml|mL|kg|克|毫升|毫米|厘米|℃|g|L)$/.test(n));
 if(measurements.some(n=>unsupportedNumber(n,p)))fail(409,'本图方案含未确认的数值，请刷新构图说明和文案。');
 const confirmed=Object.values(labFacts(p)).join('\n').split(/[\n；;。]/).filter(s=>s&&(numberLiterals(s).length?numberLiterals(s).some(n=>numberLiterals(text).includes(n)):text.includes(s)));
 const prompt=`商品外观严格以商品参考图为准，保持形状、颜色、结构和标识。不猜测背面、材质、工艺、认证或性能。\n本图使用的确认事实：${JSON.stringify(confirmed)}\n视觉系统：${p.style||''}\n整套指导：${p.globalVisualDirection||''}\n本图主题与构图：${c.description}\n类型：${c.cateName}；市场：${p.market}；平台：${p.platform}；语言：${p.language}。\n标题纯文字、背景自然干净。仅逐字排版以下锁定文案，不改写、不扩写、不新增文字：${JSON.stringify(copy)}\n三个字段全空时禁止新增文案。白底图背景必须纯白。商品参考仅允许商品图，不使用参数图。\n本图确认修订：${c.confirmationRevision||0}`;
 return {prompt,execution:{version:2,scope:'sets-lab-locked-copy',includesSharedPlan:false,promptChars:prompt.length}};
}
export function strategyResearch(r){
 if(r?.status!=='succeeded')return {status:r?'failed':'disabled',sources:[]};
 return {status:r.status,key:r.key,sources:(r.sources||[]).filter(s=>s.analysis?.relevant).map(s=>({url:s.url,title:s.title,analysis:s.analysis}))};
}

// Strategy-only diagnostics; locked copy and execution validation above stay unchanged.
function strategyOutputNumbers(text){
 // Output ratios/pixels describe the image, not the product. Keep original offsets.
 return text.replace(/\d+\s*[:：]\s*\d+|\d{3,5}\s*[xX×*]\s*\d{3,5}(?:\s*(?:px|像素))?/g,(part,index)=>{
  const context=text.slice(Math.max(0,index-40),index);
  const suffix=text.slice(index+part.length);
  if(!/主图|详情图?|参数图|出图|输出|画布|构图|比例|像素|分辨率/.test(context)||/^\s*(?:mm|cm|ml|kg|g|毫米|厘米|毫升|克)/i.test(suffix))return part;
  return ' '.repeat(part.length);
 });
}
function strategyClaimText(text){
 // Keep offsets intact so diagnostics always quote the original, unmasked response.
 const blank=part=>' '.repeat(part.length);
 const prohibited=/(?:不写|勿写|(?:禁止|不要|不得|不能|不可)(?:写|宣称|标注)|勿提|避免写)[\s\S]*?(?:等?未(?:证实|确认)(?:内容)?|(?=[。；;\n]|$|[，,]\s*(?:可标注)?已确认))/g;
 const masked=text.replace(prohibited,blank);
 // A list explicitly labelled unverified is not an affirmative claim. Never mask
 // a clause containing “已确认”, even if an unverified list follows in that clause.
 return masked.replace(/[^，,。；;\n]*?等未(?:证实|确认)(?:内容)?/g,part=>part.includes('已确认')?part:blank(part));
}
export function strategyFactIssue(out,p){
 const leaves=[];function walk(v,path='$'){if(typeof v==='string')leaves.push({path,text:v});else if(Array.isArray(v))v.forEach((x,i)=>walk(x,path+'['+i+']'));else if(v&&typeof v==='object')Object.entries(v).forEach(([k,x])=>walk(x,path+'.'+k));}walk(out);
 if(!leaves.some(v=>v.text.includes('已确认')))return '';
 const allowed=new Set(numberLiterals(Object.values(labFacts(p)).join('\n')));
 const measurement=/(?:毫米|厘米|毫升|千克|公斤|克|升|度|mm|cm|ml|mL|kg|g|L|℃|°)$/;
 const parameter=/容量|尺寸|重量|口径|高度|直径|厚度|长度|宽度|温度|耐温|净重|毛重/;
 for(const {path,text}of leaves){
  // Mask markers, preserving positions in the original string for evidence snippets.
  const masked=strategyOutputNumbers(text).replace(/(^|[\n；;。])\s*\d+[.．、)）](?!\d)\s*/g,m=>' '.repeat(m.length));
  let cursor=0;
  for(const hit of numberLiterals(masked)){
   const index=masked.indexOf(hit,cursor);cursor=index+hit.length;if(allowed.has(hit))continue;
   const before=text.slice(0,index),left=Math.max(before.lastIndexOf('。'),before.lastIndexOf('；'),before.lastIndexOf(';'),before.lastIndexOf('\n'))+1;
   const rightMatch=text.slice(index+hit.length).search(/[。；;\n]/),right=rightMatch<0?text.length:index+hit.length+rightMatch;
   const sentence=text.slice(left,right);
   const sceneCount=/^\s*(?:支|只|张|根|条|盏|把|朵|块|台|幅)/.test(masked.slice(cursor));
   if(!measurement.test(hit)&&(sceneCount||!(/已确认/.test(sentence)&&parameter.test(sentence))))continue;
   const start=Math.max(left,index-30),end=Math.min(right,Math.max(index+hit.length,start+78));
   return {fieldPath:path,hit,snippet:(start>left?'…':'')+text.slice(start,end)+(end<right?'…':''),kind:measurement.test(hit)?'measurement':'unitless-product-parameter'};
  }
  const claimText=strategyClaimText(text),claim=unconfirmedClaim(claimText,p);if(claim){const i=claimText.indexOf(claim),start=Math.max(0,i-30),end=Math.min(text.length,Math.max(i+claim.length,start+78));return {fieldPath:path,hit:claim,snippet:(start?'…':'')+text.slice(start,end)+(end<text.length?'…':''),kind:'claim'};}
 }
 return '';
}
