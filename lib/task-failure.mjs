export function safeFailureText(value,secrets=[]){
 let s=String(value??'');for(const key of secrets.filter(Boolean))s=s.split(key).join('[已隐藏]');
 return s.replace(/Bearer\s+\S+/gi,'Bearer [已隐藏]').replace(/\bsk-[\w-]+/g,'[已隐藏]').replace(/((?:api[_-]?key|authorization|token|secret)\s*[=:]\s*)[^\s,;]+/gi,'$1[已隐藏]').replace(/https?:\/\/[^\s<>]+/g,'[接口地址]').replace(/[\r\n\t]/g,' ').slice(0,1200);
}
export function taskFailure(error,secrets=[]){
 const chain=[];for(let e=error;e&&chain.length<5;e=e.cause)chain.push(e);
 const httpStatus=chain.find(e=>Number.isInteger(e.httpStatus))?.httpStatus;
 const code=chain.map(e=>e.code).find(v=>typeof v==='string')||chain.find(e=>['TimeoutError','AbortError'].includes(e.name))?.name;
 const requestId=chain.find(e=>e.providerRequestId)?.providerRequestId;
 const message=safeFailureText(error?.message||'任务失败，未提供具体原因。',secrets);
 return {message,...(httpStatus?{httpStatus}:{}),...(code?{code:safeFailureText(code,secrets)}:{}),...(requestId?{requestId:safeFailureText(requestId,secrets)}:{}),recordedAt:new Date().toISOString()};
}
export async function providerHttpFailure(response,key){
 let bytes=0,content='';
 try{for await(const chunk of response.body){bytes+=chunk.length;if(bytes>65536)break;content+=Buffer.from(chunk).toString('utf8');}}catch{}
 let detail='';try{const data=JSON.parse(content);detail=typeof data.error?.message==='string'?data.error.message:typeof data.message==='string'?data.message:'';}catch{}
 const reason=({400:'请求参数不被模型接受',401:'接口鉴权失败',402:'服务商额度不足或需要付款',403:'没有模型访问权限',404:'接口或模型不存在',429:'服务商限流或额度限制',500:'服务商内部错误',502:'服务商网关异常',503:'服务商暂不可用',504:'服务商网关超时'})[response.status]||'模型服务请求失败';
 return Object.assign(new Error(reason+'（HTTP '+response.status+'）'+(detail?'：'+safeFailureText(detail,[key]):'。服务商未返回具体错误说明。')),{httpStatus:response.status,providerRequestId:safeFailureText(response.headers.get('x-request-id')||response.headers.get('request-id')||'',[key])});
}
