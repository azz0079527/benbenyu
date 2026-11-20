import {anyeditFields,anyeditBatch} from './anyedit.mjs';
export const editingTools={upscale:['高清放大','提升图像清晰度，恢复可见纹理与边缘，不改变构图和商品外观。'],repainting:['高清重绘','对原图进行高清重绘，保持构图、主体、颜色和商标一致。'],rembg:['AI抠图','精准分离商品主体，移除原背景，替换为纯白背景，保留自然边缘。'],outpaint:['AI扩图','保持原图主体完整并自然扩展画布，补全周围背景与光影。'],eraser:['AI消除','移除指定区域的物体，自然补全背景。'],beautify:['精修美化','精修商品的光线、反光与材质，保留真实结构和标识，不改变商品。'],cleaner:['变清晰','修复模糊、噪点与压缩痕迹，保留真实细节，不编造文字。'],replace:['商品替换','将第一张图的指定商品替换为参考图商品，保持场景透视和光影一致。'],inpaint:['局部修改','仅修改用户指定的局部，区域之外保持不变。'],img2lineart:['提取线稿','将图片转为白底黑色清晰轮廓线稿，保留结构与细节。'],removewater:['去文字','去除图片中的文字，修复被覆盖的背景，保留商品外形。'],smartedit:['对话改图','按照用户要求修改原图。']};
const fail=m=>{throw Object.assign(Error(m),{status:400});};
export function editingFields(b,previous={},findAsset){
 if((b.kind||previous.kind)!=='aiediting')return {};
 const raw=b.aiediting??previous.aiediting??{};
 const tool=raw.tool||'upscale';if(!editingTools[tool])fail('请选择支持的 AI 编辑功能。');
 const normalized=anyeditFields({kind:'anyedit',anyedit:raw},{},findAsset).anyedit;
 return {aiediting:{...normalized,tool}};
}
export function editingBatch(p,settings,requestId){
 const s=p.aiediting;if(['replace','inpaint','eraser','smartedit'].includes(s.tool)&&!s.prompt.trim())fail('请填写具体修改要求。');
 if(s.tool==='replace'&&!s.referenceId)fail('商品替换需要一张参考商品图。');
 const [name,instruction]=editingTools[s.tool];
 const result=anyeditBatch({...p,kind:'anyedit',anyedit:{...s,prompt:`${instruction}\n${s.prompt}`}},settings,requestId);
 result.batch.kind='aiediting';result.batch.snapshot=structuredClone(p);
 for(const j of result.jobs){j.cardId='aiediting';j.title=name;j.task=structuredClone(s);j.aiediting=true;delete j.anyedit;}
 return result;
}
