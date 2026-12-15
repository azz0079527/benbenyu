import {randomUUID} from 'node:crypto';
import {smartFields,smartSize} from './smart.mjs';
import {anyeditModelCapabilities} from './anyedit.mjs';

function invalid(message){throw Object.assign(new Error(message),{status:400});}
const formats={
 '单细节展示':'只取一个局部，保留少量相邻轮廓说明位置。',
 '多细节拼接展示':'在同一画面用统一色温、整齐分区并列两至三个不同的可见局部，避免重复。',
 '细节 + 功能关联':'用可见的连接、开合或接触部位表现功能，不虚构操作状态。',
 '细节 + 材质对比':'突出相邻表面在光泽、纹理上的差异；材质单一时展示不同受光面。',
 '细节 + 使用痕迹':'只呈现原图确有的使用痕迹，若没有则聚焦常接触部位，不添加磨损。'
};
export function closeupFields(b,previous={},findAsset){
 return productFields(b,previous,findAsset,'closeup');
}
export function productFields(b,previous,findAsset,kind){
 if((b.kind||previous.kind)!==kind)return {};
 const {sourceIds=[],referenceId='',uploadMode='single',productType='',display='',prompt='',sourceSizes={},...raw}=b[kind]??previous[kind]??{};
 if(!['single','batch'].includes(uploadMode))invalid('请选择上传模式。');
 const limit=uploadMode==='single'?1:24;
 if(!Array.isArray(sourceIds)||sourceIds.length>limit)invalid('当前模式最多上传 '+limit+' 张商品图。');
 if(typeof referenceId!=='string')invalid('参考图无效。');
 const assetIds=referenceId?[...sourceIds,referenceId]:[...sourceIds];
 if(new Set(assetIds).size!==assetIds.length)invalid('商品图与参考图不能重复。');
 for(const id of assetIds){
  const a=typeof id==='string'&&findAsset(id);
  if(!a||a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime))invalid('请重新选择有效的商品图和参考图。');
 }
 if([productType,display,prompt].some(v=>typeof v!=='string')||productType.length>80||display.length>80||prompt.length>2000)invalid('类型与展示形式限 80 字，细节补充限 2000 字。');
 const {model,sizeMode,ratio,resolution,width,height,quantity}=smartFields({kind:'smart',smart:{quantity:1,...raw,mode:'quick',tasks:[]}}, {},findAsset).smart;
 if(quantity>4)invalid('每张商品图最多生成 4 张。');
 const sizes={};
 for(const id of sourceIds){
  const d=sourceSizes?.[id];
  if(!d)continue;
  if(![d.width,d.height].every(n=>Number.isInteger(n)&&n>=1&&n<=100000))invalid('原图尺寸无效。');
  sizes[id]={width:d.width,height:d.height};
 }
 return {assetIds,[kind]:{sourceIds,referenceId,uploadMode,productType,display,prompt,sourceSizes:sizes,model,sizeMode,ratio,resolution,width,height,quantity}};
}
function detailPrompt(s,i){
 const focus=['最具辨识度的工艺部位','材质纹理与光泽','边缘收口或连接处','局部结构与相邻轮廓'][i];
 return [
  '以第一张商品原图为唯一实物依据，识别关键部位，生成一张电商微距特写。局部占据主体，焦平面清晰，柔和侧光呈现真实质感，背景简洁。',
  s.referenceId?'第二张仅参考构图、色调和光线，严禁混入其主体、标识和配件。':'',
  s.productType&&'产品类型：'+s.productType,
  '展示形式：'+(s.display||'根据可见特征自动选择')+'。'+(Object.hasOwn(formats,s.display)?formats[s.display]:''),
  '本张优先表现'+focus+'；若不可见，改选清晰可见的局部。',
  s.prompt&&'细节补充：'+s.prompt,
  '忠实保留原有色彩、比例、纹理、文字和标识。不臆造隐藏结构、纹样或功能，不添加文案、水印或尺寸标注。'
 ].filter(Boolean).join('\n');
}
export function closeupBatch(p,settings,requestId){
 return productBatch(p,settings,requestId,'closeup','一键细节特写图',detailPrompt);
}
export function productBatch(p,settings,requestId,kind,title,makePrompt){
 const s=p[kind],model=s.model||settings.imageModel;
 if(!s.sourceIds.length)invalid('请先上传商品图片。');
 if(p.mode==='live'&&!model)invalid('请先配置图片模型。');
 const caps=anyeditModelCapabilities[model];
 if(s.sizeMode!=='custom'&&caps&&!caps.resolutions.includes(s.resolution))invalid('当前模型不支持所选分辨率。');
 const batchId=randomUUID(),createdAt=new Date().toISOString();
 const jobs=s.sourceIds.flatMap((sourceId,cardIndex)=>{
  let size=smartSize(s);
  if(s.sizeMode==='source'){
   const d=s.sourceSizes[sourceId];
   if(!d)invalid('请重新读取原图尺寸。');
   const scale={'1K':1024,'2K':2048,'4K':4096}[s.resolution]/Math.max(d.width,d.height);
   size=[d.width,d.height].map(n=>Math.max(256,Math.round(n*scale/8)*8)).join('x');
  }
  const assetIds=[sourceId,s.referenceId].filter(Boolean);
  return Array.from({length:s.quantity},(_,outputIndex)=>({
   id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:sourceId,cardIndex,outputIndex,
   title,[kind]:true,task:{...s,sourceIds:[sourceId],sourceId,sourceSizes:{}},
   prompt:makePrompt(s,outputIndex),assetIds,mode:p.mode,size,quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt
  }));
 });
 return {batch:{id:batchId,kind,projectId:p.id,projectName:p.name,requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
