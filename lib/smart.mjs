import {randomUUID} from 'node:crypto';
const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
const integer=(v,min,max,label)=>{const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)invalid(`${label}需为 ${min}–${max} 的整数。`);return n;};
export const smartDefaults=()=>({mode:'quick',prompt:'',model:'',sizeMode:'ratio',ratio:'1:1',resolution:'1K',width:1200,height:1200,quantity:2,sourceIndex:0,tasks:[]});
function parameters(raw,max=20){
 const v={...smartDefaults(),...raw};
 if(!['ratio','custom','source'].includes(v.sizeMode))invalid('请选择有效尺寸模式。');
 if(!['1:1','3:4','4:3','2:3','3:2','4:5','9:16','16:9'].includes(v.ratio))invalid('图片比例无效。');
 if(!['1K','2K','4K'].includes(v.resolution))invalid('分辨率无效。');
 return {model:String(v.model||'').trim().slice(0,200),sizeMode:v.sizeMode,ratio:v.ratio,resolution:v.resolution,width:integer(v.width,256,4096,'图片宽度'),height:integer(v.height,256,4096,'图片高度'),quantity:integer(v.quantity,1,max,'出图数量'),sourceIndex:integer(v.sourceIndex,0,9,'参考图索引')};
}
export function smartFields(b,previous={},findAsset){
 if((b.kind||previous.kind)!=='smart')return {};
 const raw=b.smart??previous.smart??smartDefaults(),refs=b.assetIds??previous.assetIds??[];
 if(!Array.isArray(refs)||refs.length>10||new Set(refs).size!==refs.length)invalid('参考图片最多 10 张，不能重复。');
 for(const id of refs){const a=findAsset(id);if(!a||a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime))invalid('请选择有效的 JPG、PNG、WebP 参考图片。');}
 const mode=raw.mode??'quick';if(!['quick','agent'].includes(mode))invalid('创作模式无效。');
 if(typeof(raw.prompt??'')!=='string'||(raw.prompt||'').length>4000)invalid('创意描述不能超过 4000 字。');
 const tasks=raw.tasks??[];if(!Array.isArray(tasks)||tasks.length>50)invalid('最多保存 50 个任务。');
 const normalized=tasks.map((t,i)=>{
  if(!t||typeof t.name!=='string'||t.name.length>30||typeof t.prompt!=='string'||t.prompt.length>3000)invalid('任务名称最多 30 字，提示词最多 3000 字。');
  const refIds=t.refIds??refs;if(!Array.isArray(refIds)||refIds.some(id=>!refs.includes(id))||new Set(refIds).size!==refIds.length)invalid('任务引用了无效素材。');
  return {...parameters(t,4),id:String(t.id||randomUUID()).slice(0,80),name:t.name,prompt:t.prompt,refIds:[...refIds]};
 });
 if(new Set(normalized.map(t=>t.id)).size!==normalized.length)invalid('任务标识不能重复。');
 return {smart:{...parameters(raw),mode,prompt:raw.prompt||'',tasks:normalized}};
}
export function smartSize(v){
 if(v.sizeMode==='custom'||v.sizeMode==='source')return `${v.width}x${v.height}`;
 const [w,h]=v.ratio.split(':').map(Number),edge={'1K':1024,'2K':2048,'4K':4096}[v.resolution];
 return `${Math.max(256,Math.round(edge*w/Math.max(w,h)/8)*8)}x${Math.max(256,Math.round(edge*h/Math.max(w,h)/8)*8)}`;
}
export function smartTasks(p){const s=p.smart;return s.mode==='quick'?[{...s,id:'quick',name:'快捷生成',refIds:p.assetIds}]:s.tasks;}
export function smartBatch(p,settings,requestId){
 const s=p.smart;if(!s.prompt.trim())invalid('请填写创意描述。');
 const tasks=smartTasks(p);if(!tasks.length)invalid('请添加至少一个出图任务。');
 if(tasks.some(t=>!t.name.trim()||!t.prompt.trim()))invalid('请补全每个任务的名称与提示词。');
 const total=tasks.reduce((n,t)=>n+t.quantity,0);if(total>80)invalid('单批最多生成 80 张图片，请减少任务或数量。');
 const batchId=randomUUID(),createdAt=new Date().toISOString();
 const jobs=tasks.flatMap((t,ti)=>{
  const model=t.model||settings.imageModel;if(p.mode==='live'&&!model)invalid('请先配置图片模型。');
  if(t.sizeMode==='source'&&!t.refIds[t.sourceIndex])invalid('原图比例需要对应的参考图片。');
  return Array.from({length:t.quantity},(_,outputIndex)=>({id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:t.id,cardIndex:ti,outputIndex,title:t.name,task:structuredClone(t),smart:true,prompt:t.prompt,assetIds:[...t.refIds],mode:p.mode,size:smartSize(t),quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt}));
 });
 return {batch:{id:batchId,kind:'smart',projectId:p.id,projectName:p.name,requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
export function smartPlanPrompt(p){return `将用户的商品图需求拆解为3至6个互补的独立出图任务，保留商品外观与已提供事实，勿编造品牌、性能、规格。用户需求：${p.smart.prompt}。只返回JSON：{"tasks":[{"name":"30字内任务名","prompt":"3000字内可独立执行的完整中文提示词，说明主体、场景、光线、构图和一致性约束"}]}。不超过15个任务。`;}
export function normalizeSmartPlan(out,p){
 if(!Array.isArray(out?.tasks)||!out.tasks.length)invalid('AI 未返回有效的任务列表。');
 return out.tasks.slice(0,15).map(t=>({ ...parameters({...p.smart,quantity:Math.min(p.smart.quantity,4)},4),id:randomUUID(),name:String(t.name||'创作任务').slice(0,30),prompt:String(t.prompt||'').slice(0,3000),refIds:[...p.assetIds]}));
}
