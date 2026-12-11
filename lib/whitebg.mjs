import {randomUUID} from 'node:crypto';
import {smartFields,smartSize} from './smart.mjs';
import {anyeditModelCapabilities} from './anyedit.mjs';
const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
export const whitebgDefaults=()=>({sourceIds:[],uploadMode:'single',model:'',sizeMode:'ratio',ratio:'1:1',resolution:'1K',width:1024,height:1024,quantity:1,sourceSizes:{}});
export function whitebgFields(b,previous={},findAsset){
 if((b.kind||previous.kind)!=='whitebg')return {};
 const s={...whitebgDefaults(),...(b.whitebg??previous.whitebg)};
 if(!['single','batch'].includes(s.uploadMode))invalid('白底图模式无效。');
 const limit=s.uploadMode==='single'?1:15;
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
 if(s.sourceIds.length>(s.uploadMode==='batch'?15:1))invalid('商品图数量超出当前模式上限。');
 if(s.sourceIds.length*s.quantity>80)invalid('单批最多生成 80 张，请减少图片或出图数量。');
 const model=s.model||settings.imageModel;
 if(p.mode==='live'&&!model)invalid('请先配置图片模型。');
 if(s.sizeMode!=='custom'&&anyeditModelCapabilities[model]&&!anyeditModelCapabilities[model].resolutions.includes(s.resolution))invalid('当前模型支持 1K、2K，请调整分辨率。');
 const batchId=randomUUID(),createdAt=new Date().toISOString();
 const prompt=`将提供的唯一一张参考图处理成电商纯白底商品图。仅替换背景并整理构图，保持原商品真实外观。
背景：移除原背景、场景、台面及能明确判定为拍摄辅助物的人物、手、道具和支架。直接露出的背景全部使用均匀纯白 RGB(255,255,255)，无灰底、渐变、纹理、装饰、接触阴影、地面投影或台面倒影。保留商品表面自身的明暗、高光与材质反光。
商品范围：保留商品本体、包装、吊牌、底座及随附配件。套装或多件同款保持原有件数、朝向和相对位置。无法确定旁边物件是否属于商品、包装或随附件时，默认保留在原位。保留实物上的文字、图案与品牌标识，移除后期叠加的促销字、水印、边框和尺寸标注。
构图：按本次任务指定的输出画幅构图，只有选择原图比例时才沿用原画幅。商品或组合整体居中，等比缩放，保持原拍摄视角、朝向和透视。更换画幅时通过调整留白适配。原图可见的商品部分全部入画，最近一侧留白约为画布短边的 5%–10%，其余方向自然留白。不为凑边距裁切、拉伸、旋转或重新摆位。
商品还原：保持外形、结构、比例、颜色、纹理、透明度及实物印刷内容。保留哑光颗粒、陶瓷釉面、金属和电镀表面的真实明暗及反射。仅清除可明确辨认的旧场景映像和背景串色。不改色、不磨皮、不锐化美化，不添加描边、文字、标签、标识、道具或额外商品。
透明与镂空：直接露出背景的孔洞使用纯白。透过透明或半透明材质看到的旧场景换成白底，保留材质自身的色调、透明度、折射、厚度和高光。玻璃、水晶的杯沿与棱面保持清晰，厚壁和杯底保留自然灰度；有色玻璃和磨砂塑料保留原有质感。杯身中央按原图材质呈现白底下的透光效果：无色清透玻璃自然透出白底；有色玻璃透出的光保留商品本身的色相、浓淡和透光程度；磨砂玻璃保留原有漫射与朦胧感。仅清除可辨认的旧场景和背景串色，避免额外叠加均匀灰雾。保留原图可见的纵向高光、两侧杯壁明暗过渡及厚壁和杯底的折射层次。对透明容器，将参考图中可见的口沿、左右外壁、厚底分界和底部外沿作为同一整体保留。居中和调整留白时，所有这些部位一起平移，并按同一个缩放因子等比缩放；保持总高度与口沿外宽的比例、各高度处的外壁宽度、口沿椭圆形状和厚底位置。按参考图保留口沿的可见厚度及两端与杯壁衔接的轮廓。保留玻璃口沿的真实反光，避免将反光重绘成原图没有的加厚、外翻、卷边或局部凸起。清除透过杯壁看到的旧场景时，保持可见外壁位置，勿把内圈、折射线或高光误作外边界。精细处理毛发、细线和透明边缘，去除抠图产生的锯齿、晕边及残留背景色边。
裁切与遮挡：原图边缘已经裁掉的部分不补全。移除手或拍摄道具后，仅当相邻可见轮廓能够直接、明确延续时，允许接续该段轮廓。走向无法确定时保留可见范围，不推测或重建被遮住的商标、文字、图案、结构、背面或内部细节。`;
 const jobs=s.sourceIds.flatMap((sourceId,cardIndex)=>{
  let size=smartSize(s);
  if(s.sizeMode==='source'){const d=s.sourceSizes[sourceId];if(!d)invalid('请重新读取原图尺寸后提交。');const edge={'1K':1024,'2K':2048,'4K':4096}[s.resolution],max=Math.max(d.width,d.height);size=[d.width,d.height].map(n=>Math.max(256,Math.round(edge*n/max/8)*8)).join('x');}
  return Array.from({length:s.quantity},(_,outputIndex)=>({id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:sourceId,cardIndex,outputIndex,title:'一键白底图',whitebg:true,task:{...structuredClone(s),sourceId},prompt,assetIds:[sourceId],mode:p.mode,size,quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt}));
 });
 return {batch:{id:batchId,kind:'whitebg',projectId:p.id,projectName:p.name,requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}
