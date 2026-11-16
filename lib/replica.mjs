import {randomUUID} from 'node:crypto';

const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
const integer=(v,min,max,label)=>{const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)invalid(`${label}需为 ${min}–${max} 的整数。`);return n;};
export function replicaFields(b,previous={},findAsset){
  if((b.kind||previous.kind)!=='replica')return {};
  const raw=b.replica??previous.replica??{};
  const mode=raw.uploadMode??'single';if(!['single','batch'].includes(mode))invalid('请选择单产品或批量模式。');
  const assetIds=b.assetIds??previous.assetIds??[];
  if(!Array.isArray(assetIds)||assetIds.length>(mode==='single'?1:6))invalid(mode==='single'?'单产品仅支持 1 张商品图。':'批量最多支持 6 张商品图。');
  const referenceIds=raw.referenceIds??[];
  if(!Array.isArray(referenceIds)||referenceIds.length>20||new Set(referenceIds).size!==referenceIds.length)invalid('参考图最多 20 张，请勿重复添加。');
  if(new Set(assetIds).size!==assetIds.length)invalid('商品图不能重复。');
  for(const k of [...assetIds,...referenceIds]){const a=findAsset(k);if(!a||a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime))invalid('图像复刻仅支持有效的 JPG、PNG、WebP 素材。');}
  const sizes=['ratio','custom','source'];const sizeMode=raw.sizeMode??'ratio';if(!sizes.includes(sizeMode))invalid('尺寸模式不正确。');
  const ratio=raw.ratio??'1:1';if(!['1:1','3:4','4:3','2:3','3:2','4:5','9:16','16:9'].includes(ratio))invalid('图片比例不正确。');
  const resolution=raw.resolution??'1K';if(!['1K','2K','4K'].includes(resolution))invalid('分辨率不正确。');
  const width=integer(raw.width??1200,256,4096,'图片宽度'),height=integer(raw.height??1200,256,4096,'图片高度');
  const model=String(raw.model??'').trim();if(model.length>200)invalid('模型名称过长。');
  return {replica:{uploadMode:mode,referenceIds:[...referenceIds],quantity:integer(raw.quantity??1,1,mode==='single'?20:4,'每组合出图数量'),sizeMode,ratio,resolution,width,height,model,prompt:String(raw.prompt??'').slice(0,2000)}};
}
export function replicaSize(r){
  if(r.sizeMode==='custom'||r.sizeMode==='source')return `${r.width}x${r.height}`;
  const [w,h]=r.ratio.split(':').map(Number),edge={'1K':1024,'2K':2048,'4K':4096}[r.resolution];
  return `${Math.max(256,Math.round(edge*w/Math.max(w,h)/8)*8)}x${Math.max(256,Math.round(edge*h/Math.max(w,h)/8)*8)}`;
}
export function replicaCount(p){return p.assetIds.length*(p.replica?.referenceIds.length||0)*(p.replica?.quantity||1);}
export function replicaBatch(p,settings,requestId){
  const r=p.replica;if(!r||!p.assetIds.length||!r.referenceIds.length)invalid('请上传商品图和参考图后再生成。');
  const total=replicaCount(p);if(total>80)invalid(`当前组合共 ${total} 张，本地单批最多生成 80 张，请减少图片或出图数量。`);
  const model=r.model||settings.imageModel;if(!model)invalid('请先在模型设置中配置图片模型。');
  const createdAt=new Date().toISOString(),batchId=randomUUID();
  const jobs=p.assetIds.flatMap((productId,pi)=>r.referenceIds.flatMap((referenceId,ri)=>Array.from({length:r.quantity},(_,outputIndex)=>{
    const cardIndex=pi*r.referenceIds.length+ri,cardId=`replica-${pi}-${ri}`;
    const title=`商品 ${pi+1} · 参考 ${ri+1} · 第 ${outputIndex+1} 张`;
    const prompt=`这是双图商品视觉复刻任务。第 1 张图片是唯一商品主体依据；第 2 张图片是风格参考。\n严格保持第 1 张商品的轮廓、结构、材质质感、颜色、比例及原有标识。将其融入第 2 张参考图的构图、视角、灯光方向、色彩和场景氛围。第 2 张中的商品不能替代第 1 张商品，不复制参考图中的品牌标识、水印或无关文字。不要虚构商品规格和功效。\n${p.product?'商品名称：'+p.product+'。\n':''}${r.prompt?'补充要求：'+r.prompt:'自然完成商品与场景的融合，保持商品细节清楚。'}\n输出 ${replicaSize(r)}，只返回完成后的图片。`;
    return {id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId,cardIndex,outputIndex,title,prompt,assetIds:[productId,referenceId],replicaPair:{productId,referenceId,productIndex:pi,referenceIndex:ri},task:{id:cardId,index:cardIndex,title,prompt,referenceAssetIds:[productId,referenceId],imgNum:r.quantity,imgRatio:r.ratio,size:replicaSize(r),model,quality:p.quality||'auto',outputKind:'main'},mode:'live',size:replicaSize(r),quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt};
  })));
  return {batch:{id:batchId,projectId:p.id,projectName:p.name,kind:'replica',requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
