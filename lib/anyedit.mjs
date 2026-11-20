import {randomUUID} from 'node:crypto';
import {smartFields,smartSize} from './smart.mjs';
const invalid=message=>{throw Object.assign(new Error(message),{status:400});};
export const anyeditDefaults=()=>({prompt:'',sourceId:'',referenceId:'',model:'',sizeMode:'source',ratio:'1:1',resolution:'1K',width:1024,height:1024,quantity:1});
export function anyeditFields(b,previous={},findAsset){
 if((b.kind||previous.kind)!=='anyedit')return {};
 const s={...anyeditDefaults(),...(b.anyedit??previous.anyedit)};
 if(typeof s.prompt!=='string'||s.prompt.length>2000)invalid('修改要求不能超过 2000 字。');
 for(const key of ['sourceId','referenceId']){
  if(typeof s[key]!=='string')invalid('图片标识无效。');
  if(s[key]){const a=findAsset(s[key]);if(!a||a.deleted||!['image/png','image/jpeg','image/webp'].includes(a.mime))invalid('请选择有效的 JPG、PNG 或 WebP 图片。');}
 }
 if(s.sourceId&&s.sourceId===s.referenceId)invalid('参考图不能与原图相同。');
 if(!Number.isInteger(s.quantity)||s.quantity<1||s.quantity>2)invalid('出图数量需为 1–2 张。');
 const normalized=smartFields({kind:'smart',assetIds:s.sourceId?[s.sourceId]:[],smart:{...s,mode:'quick',sourceIndex:0,tasks:[]}}, {},findAsset).smart;
 const {mode,sourceIndex,tasks,...params}=normalized;
 return {anyedit:{...params,sourceId:s.sourceId,referenceId:s.referenceId}};
}
export function anyeditBatch(p,settings,requestId){
 const s=p.anyedit;
 if(!s.sourceId)invalid('请先上传需要修改的原图。');
 if(!s.prompt.trim())invalid('请填写修改要求。');
 const model=s.model||settings.imageModel;
 if(s.sizeMode!=='custom'&&anyeditModelCapabilities[model]&&!anyeditModelCapabilities[model].resolutions.includes(s.resolution))invalid('当前模型支持 1K、2K，请调整分辨率。');
 if(p.mode==='live'&&!model)invalid('请先配置图片模型。');
 const batchId=randomUUID(),createdAt=new Date().toISOString();
 const assetIds=[s.sourceId,...s.referenceId?[s.referenceId]:[]];
 const prompt=`编辑第一张原图。用户修改要求：${s.prompt}\n${s.referenceId?'第二张图片仅作为用户所述修改的视觉参考，不作为被编辑的原图。':''}仅修改用户要求的部分，保留其余主体、结构、材质、图案、文字与标识；如修改要求明确涉及这些部分，以用户要求为准。不额外添加水印或无关元素。`;
 const jobs=Array.from({length:s.quantity},(_,outputIndex)=>({id:randomUUID(),batchId,projectId:p.id,projectName:p.name,cardId:'anyedit',cardIndex:0,outputIndex,title:'万能改图',task:structuredClone(s),anyedit:true,prompt,assetIds:[...assetIds],mode:p.mode,size:smartSize(s),quality:p.quality||'auto',model,status:'queued',createdAt,updatedAt:createdAt}));
 return {batch:{id:batchId,kind:'anyedit',projectId:p.id,projectName:p.name,requestId,schemaVersion:2,snapshot:structuredClone(p),createdAt,jobIds:jobs.map(j=>j.id)},jobs};
}

// These IDs share the published 1K/2K capability profile. Service configuration can extend this table.
export const anyeditModelCapabilities=Object.fromEntries(['seedream5.5','seedream5Pro','seedream5Flash','qwen_image3_pro'].map(model=>[model,{resolutions:['1K','2K']}]));
