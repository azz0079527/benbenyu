import {reasoningParams} from './model-reasoning.mjs';
import {providerHttpFailure,taskFailure} from './task-failure.mjs';
import {modelFetch} from './model-transport.mjs';
import {observeModelRequest} from './model-costs.mjs';
import {deflateSync} from 'node:zlib';

// A generated red square supplies a real image input without using customer data.
function testPng(){
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;}return (c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const t=Buffer.from(type),n=Buffer.alloc(4),sum=Buffer.alloc(4);n.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([t,data])));return Buffer.concat([n,t,data,sum]);};
 const header=Buffer.alloc(13);header.writeUInt32BE(64,0);header.writeUInt32BE(64,4);header[8]=8;header[9]=2;
 const pixels=Buffer.alloc(64*(1+64*3));for(let y=0;y<64;y++)for(let x=0;x<64;x++)pixels[y*193+1+x*3]=255;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
const testImage=testPng();
const pending=new Set();
export async function testModelGeneration(model,shared,{fetchImpl=modelFetch,timeoutMs=model.type==='image'?600000:180000}={}){
 const started=performance.now(),image=model.type==='image';
 const edit=image&&model.imageRequestMode!=='generations';
 const result=(status,message,extra={})=>({status,message,model:model.model,checkedAt:new Date().toISOString(),durationMs:Math.round(performance.now()-started),method:image?(edit?'image-edit':'image-generation'):'vision-generation',...extra});
 if(pending.has(model.id))return result('failed','此模型正在测试，请等待当前测试完成，避免重复计费。');
 const base=model.baseUrl||(image?shared.imageBaseUrl||shared.baseUrl:shared.baseUrl);
 const key=model.apiKey||(image?shared.imageApiKey||shared.apiKey:shared.apiKey);
 if(!base||!key)return result('failed','接口地址或密钥未配置，请先保存。');
 if(image?!shared.allowed:!(shared.textAllowed??shared.allowed))return result('failed','该类模型实际调用尚未启用，请先开启服务。');
 try{const u=new URL(base);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error();}catch{return result('failed','接口地址格式无效，请检查配置。');}
 pending.add(model.id);
 try{
  const body=image?{model:model.model,prompt:'A plain red square centered on a white background. No text.',size:'1024x1024',n:1}:{model:model.model,...reasoningParams(model),messages:[{role:'user',content:[{type:'text',text:'请识别图片中占主要面积的颜色，只用一句中文回答。'},{type:'image_url',image_url:{url:'data:image/png;base64,'+testImage}}]}]};
  const route=image?(edit?'/images/edits':'/images/generations'):'/chat/completions';
  let payload=JSON.stringify(body);
  if(edit){
   payload=new FormData();
   payload.append('image[]',new Blob([Buffer.from(testImage,'base64')],{type:'image/png'}),'fixture.png');
   for(const [key,value] of Object.entries({...body,quality:'auto'}))payload.set(key,String(value));
  }
  const data=await observeModelRequest(async()=>{
   const response=await fetchImpl(base.replace(/\/$/,'')+route,{method:'POST',headers:{Authorization:`Bearer ${key}`,...(edit?{}:{'Content-Type':'application/json'})},body:payload,redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
   if(!response.ok)throw await providerHttpFailure(response,key);
   let size=0;const chunks=[];
   for await(const chunk of response.body){size+=chunk.length;if(size>42*1024*1024)throw Object.assign(Error(),{testFailure:'模型返回内容过大，无法验证。'});chunks.push(chunk);}
   try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(Error(),{testFailure:'模型未返回有效 JSON 结果。'});}
  });
  if(!image){
   const output=data.choices?.[0]?.message?.content;
   if(typeof output!=='string'||!output.trim())return result('failed','模型未返回有效文本，实际调用验证失败。');
   // Recognizing the supplied image is required; an arbitrary reply is insufficient.
   const reply=output.trim().slice(0,1000);
   if(!/红|\bred\b/i.test(reply))return result('unconfirmed','模型已返回文本，但未正确识别测试图的红色，识图能力未通过。',{output:reply});
   return result('success','实际文字及图片输入调用成功，模型正确识别了红色测试图。',{output:reply,usage:data.usage?{inputTokens:data.usage.prompt_tokens??data.usage.input_tokens,outputTokens:data.usage.completion_tokens??data.usage.output_tokens}:null});
  }
  const encoded=data.data?.[0]?.b64_json;
  if(typeof encoded!=='string'||!encoded)return result('failed',data.data?.[0]?.url?'模型仅返回图片网址，当前应用要求 base64 图片，未通过实际适配验证。':'模型未返回 base64 图片，生图验证失败。');
  const bytes=Buffer.from(encoded,'base64');
  const png=bytes.length>24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=bytes.length>16&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(bytes.length>30*1024*1024||!png&&!jpeg&&!webp)return result('failed','返回内容不是支持的 PNG、JPG 或 WebP 图片，生图验证失败。');
  return result('success','实际生图调用成功，已取得测试图片。',{image:'data:'+(png?'image/png':jpeg?'image/jpeg':'image/webp')+';base64,'+bytes.toString('base64')});
 }catch(error){
  if(error.httpStatus){const failure=taskFailure(error,[key]);return result('failed',failure.message+(failure.requestId?' 请求编号：'+failure.requestId:''),{failure});}
  return result('failed',error.testFailure||(['TimeoutError','AbortError'].includes(error.name)?'等待模型返回超时，服务商可能已计费，请先核对账单再重试。':'实际调用连接失败或中断，服务商可能已计费，请先核对调用记录。'));
 }finally{pending.delete(model.id);}
}
