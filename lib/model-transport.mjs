import {Agent} from 'undici';

export const modelConnectionTimeoutMs=30000;
const dispatcher=new Agent({connect:{timeout:modelConnectionTimeoutMs}});

// Only retry failure to establish a connection. A response error or dropped
// established socket may follow supplier execution and must never be replayed.
export async function modelFetch(url,options,{fetchImpl=fetch,onRetry}={}){
 for(let attempt=0;attempt<2;attempt++){
  options.signal?.throwIfAborted();
  try{return await fetchImpl(url,{...options,dispatcher});}
  catch(error){
   if(attempt||error?.cause?.code!=='UND_ERR_CONNECT_TIMEOUT'||options.signal?.aborted)throw error;
   onRetry?.({code:'UND_ERR_CONNECT_TIMEOUT',attempt:2});
  }
 }
}
