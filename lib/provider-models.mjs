import {reasoningProfile,validateReasoning,validateHelpReasoning,validateSetsReasoning} from './model-reasoning.mjs';
import {randomUUID} from 'node:crypto';
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
export function modelEntries(saved,legacy,imageModels=[]){
 if(Array.isArray(saved.models))return saved.models;
 return [
  ...(legacy.textModel?[{id:'legacy-text',type:'text',model:legacy.textModel,name:'文本 / 识图模型',enabled:true}]:[]),
  ...[...new Set([legacy.imageModel,...imageModels].filter(Boolean))].map((model,i)=>({id:'legacy-image-'+i,type:'image',model,name:model,enabled:true}))
 ];
}
export function selectModel(entries,type,requested){
 const active=entries.filter(m=>m.type===type&&m.enabled);
 return active.find(m=>m.model===requested)||active[0]||null;
}
export function saveModel(entries,input){
 const old=input.id?entries.find(m=>m.id===input.id):null;
 if(input.id&&!old)fail('模型不存在，请刷新。');
 const value={...old,...input,id:old?.id||randomUUID()};
 if(Object.hasOwn(input,'setsReasoning')){
  // Validate the patch before merging so null, arrays and unknown keys cannot be discarded.
  validateSetsReasoning({...value,setsReasoning:input.setsReasoning});
  value.setsReasoning={...old?.setsReasoning,...input.setsReasoning};
 }
 if(!['text','image'].includes(value.type)||typeof value.enabled!=='boolean')fail('请选择模型类型和启用状态。');
 if(typeof value.model!=='string'||!value.model.trim()||value.model.length>200)fail('请填写模型 ID，最多 200 字。');
 const imageRequestMode=value.imageRequestMode??'edits';
 if(value.type==='image'&&!['edits','generations'].includes(imageRequestMode))fail('请选择有效的图片接口方式。');

 if(entries.length>=100&&!old)fail('最多配置 100 个模型。');
 const baseUrl=String(value.baseUrl||'').trim();
 if(baseUrl){let u;try{u=new URL(baseUrl);}catch{fail('请输入有效接口地址。');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)fail('接口地址格式无效。');}
 const apiKey=input.clearKey?'':String(input.apiKey||old?.apiKey||'').trim();
 if(apiKey.length>2000||baseUrl.length>500)fail('接口配置过长。');
 const normalizedUrl=url=>String(url||'').trim().replace(/\/+$/,'').toLowerCase();
 if(entries.some(m=>m.id!==value.id&&m.type===value.type&&m.model===value.model.trim()&&normalizedUrl(m.baseUrl)===normalizedUrl(baseUrl)&&(m.apiKey||'')===apiKey))fail('该模型的相同接口与密钥配置已存在。');
 const reasoningEffort=validateReasoning(value);
 const helpReasoning=validateHelpReasoning(value);
 const setsReasoning=validateSetsReasoning(value);
 const result={reasoningEffort,helpReasoning,setsReasoning,id:value.id,type:value.type,model:value.model.trim(),name:String(value.name||value.model).trim().slice(0,100),enabled:value.enabled,baseUrl,apiKey,...(value.type==='image'?{imageRequestMode}:{})};
 return old?entries.map(m=>m.id===old.id?result:m):[...entries,result];
}
export const safeModels=entries=>entries.map(({apiKey,...m})=>({...m,hasKey:!!apiKey,reasoning:reasoningProfile(m)}));
