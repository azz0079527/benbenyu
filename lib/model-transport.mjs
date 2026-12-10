import {Agent} from 'undici';
import {AsyncLocalStorage} from 'node:async_hooks';
import {channel} from 'node:diagnostics_channel';

// Associate events by request identity: concurrent requests may share a pool.
const transportScope=new AsyncLocalStorage();
const requestTimings=new WeakMap();
const usedSockets=new WeakSet();
channel('undici:request:create').subscribe(({request})=>{
 const timing=transportScope.getStore();
 if(timing)requestTimings.set(request,timing);
});
channel('undici:client:sendHeaders').subscribe(({request,socket})=>{
 const timing=requestTimings.get(request);
 if(timing){timing.sendStartedAt=Date.now();timing.connectionReused=usedSockets.has(socket);}
 usedSockets.add(socket);
});
for(const [name,key] of [['bodySent','bodySentAt'],['headers','headersReceivedAt']]){
 channel('undici:request:'+name).subscribe(({request})=>{
  const timing=requestTimings.get(request);
  if(timing)timing[key]=Date.now();
 });
}

export const modelConnectionTimeoutMs=30000;
export const modelResponseTimeoutMs=600000;
const dispatcher=new Agent({connect:{timeout:modelConnectionTimeoutMs},headersTimeout:modelResponseTimeoutMs,bodyTimeout:modelResponseTimeoutMs});

// Only retry failure to establish a connection. A response error or dropped
// established socket may follow supplier execution and must never be replayed.
export async function modelFetch(url,options,{fetchImpl=fetch,onRetry,onTransportTiming}={}){
 const attempts=[];
 for(let attempt=0;attempt<2;attempt++){
  options.signal?.throwIfAborted();
  const timing={attempt:attempt+1,startedAt:Date.now()};
  attempts.push(timing);
  try{return await transportScope.run(onTransportTiming?timing:undefined,()=>fetchImpl(url,{...options,dispatcher}));}
  catch(error){
   timing.failed=true;
   const code=error?.cause?.code||error?.code;
   if(typeof code==='string'&&/^[A-Z0-9_]+$/.test(code))timing.errorCode=code;
   if(attempt||error?.cause?.code!=='UND_ERR_CONNECT_TIMEOUT'||options.signal?.aborted)throw error;
   onRetry?.({code:'UND_ERR_CONNECT_TIMEOUT',attempt:2});
  }finally{
   timing.endedAt=Date.now();
   onTransportTiming?.(attempts.map(item=>({...item})));
  }
 }
}
