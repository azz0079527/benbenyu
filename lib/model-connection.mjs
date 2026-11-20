import {modelFetch} from './model-transport.mjs';

// Read-only discovery: never submit a generation or switch to another model.
export async function testModelConnection(model,shared,{fetchImpl=modelFetch,timeoutMs=15000}={}){
 const start=performance.now();
 const result=(status,message)=>({status,message,model:model.model,checkedAt:new Date().toISOString(),durationMs:Math.round(performance.now()-start),method:'models-list'});
 const image=model.type==='image';
 const base=model.baseUrl||(image?shared.imageBaseUrl||shared.baseUrl:shared.baseUrl);
 const key=model.apiKey||(image?shared.imageApiKey||shared.apiKey:shared.apiKey);
 if(!base||!key)return result('failed','接口地址或密钥未配置，请先保存配置。');
 let url;
 try{url=new URL(base);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash)throw Error();}
 catch{return result('failed','接口地址格式无效，请检查已保存的配置。');}
 try{
  const response=await fetchImpl(base.replace(/\/$/,'')+'/models',{method:'GET',headers:{Authorization:`Bearer ${key}`,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
  if(!response.ok){
   const status=response.status;
   await response.body?.cancel();
   if(status===401||status===403)return result('failed',`鉴权失败（HTTP ${status}），请检查密钥和模型访问权限。`);
   if(status===404||status===405)return result('unconfirmed','接口已响应，但不支持模型列表查询，无法确认此模型是否可用。');
   if(status===429)return result('failed','请求受限（HTTP 429），请稍后再试。');
   return result('failed',`接口响应异常（HTTP ${status}），请检查服务商状态。`);
  }
  let bytes=0;const chunks=[];
  for await(const chunk of response.body){bytes+=chunk.length;if(bytes>2*1024*1024)return result('unconfirmed','接口已响应，但模型列表过大，无法确认此模型。');chunks.push(chunk);}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return result('unconfirmed','接口已响应，但未返回有效模型列表，无法确认此模型。');}
  if(!Array.isArray(data.data))return result('unconfirmed','接口已响应，但未返回标准模型列表，无法确认此模型。');
  return data.data.some(entry=>entry?.id===model.model)
   ?result('success','连接和鉴权成功，模型列表包含此模型。未验证实际生成能力。')
   :result('unconfirmed','连接和鉴权成功，但列表中没有此模型，请核对模型 ID 或服务商权限。');
 }catch(error){
  return result('failed',error.name==='TimeoutError'||error.name==='AbortError'?'连接测试超时，请稍后重试。':'无法连接接口，请检查地址、网络及服务商状态。');
 }
}
