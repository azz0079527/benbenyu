import {randomUUID} from 'node:crypto';
import {smartFields,smartSize} from './smart.mjs';
import {anyeditModelCapabilities} from './anyedit.mjs';
const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
export const whitebgDefaults=()=>({sourceIds:[],uploadMode:'single',model:'',sizeMode:'ratio',ratio:'1:1',resolution:'1K',width:1024,height:1024,quantity:1,sourceSizes:{}});
export function whitebgFields(b,previous={},findAsset){
 if((b.kind||previous.kind)!=='whitebg')return {};
 const s={...whitebgDefaults(),...(b.whitebg??previous.whitebg)};
 if(!['single','batch'].includes(s.uploadMode))invalid('白底图模式无效。');
 const limit=s.uploadMode==='single'?1:24;
 if(!Array.isArray(s.sourceIds)||s.sourceIds.length>limit||new Set(s.sourceIds).size!==s.sourceIds.length)invalid(`当前模式最多选择 ${limit} 张不同的商品图。`);
 for(const id of s.sourceIds){const a=typeof id==='string'&&findAsset(id);if(!a||a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime))invalid('请选择有效的 JPG、PNG 或 WebP 商品图。');}
 const max=4;
 if(!Number.isInteger(s.quantity)||s.quantity<1||s.quantity>max)invalid(`每张商品图出图数量需为 1–${max} 张。`);
 const normalized=smartFields({kind:'smart',assetIds:[],smart:{...s,prompt:'',mode:'quick',sourceIndex:0,tasks:[]}}, {},findAsset).smart;
 const {mode,sourceIndex,tasks,prompt,...params}=normalized;
 const sourceSizes={};
 for(const id of s.sourceIds){const d=s.sourceSizes?.[id];if(d){if(![d.width,d.height].every(n=>Number.isInteger(n)&&n>=1&&n<=100000))invalid('原图尺寸无效。');sourceSizes[id]={width:d.width,height:d.height};}}
 return {assetIds:[...s.sourceIds],whitebg:{...params,sourceIds:[...s.sourceIds],uploadMode:s.uploadMode,sourceSizes}};
}
export function whitebgBatch(p,settings,requestId){
 const s=p.whitebg;if(!s.sourceIds.length)invalid('请先上传商品图片。');
 if(s.sourceIds.length*s.quantity>80)invalid('单批最多生成 80 张，请减少图片或出图数量。');
 const model=s.model||settings.imageModel;
 if(p.mode==='live'&&!model)invalid('请先配置图片模型。');
 if(s.sizeMode!=='custom'&&anyeditModelCapabilities[model]&&!anyeditModelCapabilities[model].resolutions.includes(s.resolution))invalid('当前模型支持 1K、2K，请调整分辨率。');
 const batchId=randomUUID(),createdAt=new Date().toISOString();
 const prompt='将提供的唯一一张商品原图处理成纯白背景商品主图。准确提取商品主体并移除原背景、场景、道具和非商品元素；背景为均匀纯白 RGB(255,255,255)，不得出现灰底、渐变、纹理或装饰。商品完整居中，保留合理边距，不裁切主体。严格保持原图商品真实外形、结构、视角、比例、颜色、材质、透明度、包装文字和品牌标识，精细处理毛发、细线、镂空及透明边缘，不出现残留色边。不虚构不可见细节，不添加新文字、水印、边框或额外商品。';
 const jobs=s.sourceIds.flatMap((sourceId,cardIndex)=>{
  let size=smartSize(s);
  if(s.sizeMode==='source'){const d=s.sourceSizes[sourceId];if(!d)invalid('请重新读取原图尺寸后提交。');const edge={'1K':1024,'2K':2048,'4K':4096}[s.resolution],max=Math.max(d.width,d.height);size=[d.width,d.height].map(n=>Math.max(256,Math.round(edge*n/max/8)*8)).join('x');}
  return Array.from({length:s.quantity},(_,outputIndex)=>({id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:sourceId,cardIndex,outputIndex,title:'一键白底图',whitebg:true,task:{...structuredClone(s),sourceId},prompt,assetIds:[sourceId],mode:p.mode,size,quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt}));
 });
 return {batch:{id:batchId,kind:'whitebg',projectId:p.id,projectName:p.name,requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
