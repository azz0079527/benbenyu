// Planning sees the full upload list; generation sees only this task's images.
// AI may include a specification source in its bindings. Keep its extracted
// facts in text, while sending only actual product photos to image generation.
export function separatePlanningReferences(card,project){
 const ids=project.assetIds||[],isSpec=id=>project.assetPurposes?.[id]==='spec';
 const pool=ids.filter(id=>!isSpec(id));
 let refs=Array.isArray(card.referenceAssetIds)?card.referenceAssetIds:
  Array.isArray(card.referenceImageNumbers)&&card.referenceImageNumbers.length?card.referenceImageNumbers.map(n=>{
   if(!Number.isInteger(n)||n<1||n>ids.length)throw Object.assign(new Error('AI 策划引用了不存在的素材编号，请重新策划。'),{status:400});
   return ids[n-1];
  }):pool;
 if(refs.some(id=>!ids.includes(id)))throw Object.assign(new Error('AI 策划引用了本企划以外的素材，请重新策划。'),{status:400});
 refs=refs.filter(id=>!isSpec(id));if(!refs.length)refs=pool;
 const rewrite=value=>String(value||'').replace(/参考图\s*(\d+)((?:\s*[、,，和及]\s*\d+)*)/g,(whole,first,rest)=>{
  const numbers=(first+rest).match(/\d+/g).map(Number);
  if(!numbers.some(n=>isSpec(ids[n-1])))return whole;
  return numbers.map(n=>isSpec(ids[n-1])?'已提供的参数资料':'参考图'+n).join('、');
 });
 return {...card,referenceAssetIds:refs,prompt:rewrite(card.prompt),description:rewrite(card.description||card.role),role:rewrite(card.role)};
}
export function localizeTaskReferences(card,project,{fromGlobal=false}={}){
 const refs=card.referenceAssetIds||[],map=new Map(refs.map((id,i)=>[project.assetIds.indexOf(id)+1,i+1]));
 const pattern=/参考图\s*(\d+)((?:\s*[、,，和及]\s*\d+)*)/g;
 const text=[card.prompt,card.description,card.role].join('\n');
 const numbers=[...text.matchAll(pattern)].flatMap(m=>(m[1]+m[2]).match(/\d+/g).map(Number));
 if(card.referenceNumbering==='local'&&!fromGlobal&&numbers.some(n=>n<1||n>refs.length))throw Object.assign(new Error('任务参考图编号超出本次图片范围，请更新该图方案。'),{status:400});
 const migrate=fromGlobal||(card.referenceNumbering!=='local'&&numbers.some(n=>n>refs.length));
 if(!migrate)return card;
 const replace=value=>String(value||'').replace(pattern,(whole,first,rest)=>{
  const nums=(first+rest).match(/\d+/g).map(Number);
  if(nums.some(n=>!map.has(n)))throw Object.assign(new Error('任务中的参考图未绑定到当前商品，请更新该图方案后重试。'),{status:400});
  return '参考图'+nums.map(n=>map.get(n)).join('、');
 });
 return {...card,prompt:replace(card.prompt),description:replace(card.description),role:replace(card.role),referenceNumbering:'local'};
}
export const setsProductOnlyGuidance="商品图只识别实际售卖的主体及其真实组成部分，例如轮廓、结构、本色、纹理和商品本体原有标识。忽略主体之外的背景、布景、人物、道具、摆拍配件和画面上叠加的广告字、角标与水印，不提取、不描述，也不把它们当作卖点、参数或场景依据。能否随商品售卖以用户资料为准。";
export function productFidelityGuidance(p){
 if(p.kind!=='sets')return '';
 return '商品还原优先于创意：逐款保持杯身或主体的真实高宽比、口部与底部轮廓、把手大小和连接位置，不为构图、持握或装入饮品拉高、变瘦或放大把手。使用自然透视，避免广角近大远小；摆位无法兼顾时调整机位和道具，不改商品。局部纹理须对应参考中的同一部位，不新增纹路，不把高反差描边、锐化或银白金属反光当成纹理细节。单张只设一个清楚的使用动作，优先稳定自然的接触和受力关系；不为求新叠加双手协作、悬空持杯和倒液等复杂动作。参数核对统一读取本次提供的已确认规格及各 SKU 的确认资料；已知但本图不展示应写“不展示”，不得误写“未提供”。只有归属明确的参数才对应具体SKU。';
}
