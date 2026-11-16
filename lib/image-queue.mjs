export const MAX_USER_IMAGE_CONCURRENCY=6;
export function imageConcurrency(user){
 const n=user?.imageConcurrency;
 return Number.isInteger(n)&&n>=1&&n<=MAX_USER_IMAGE_CONCURRENCY?n:1;
}
// One shared pool for all image features. Reserve slots synchronously so repeated
// wake-ups cannot submit a queued task twice, even before run() changes its status.
export function createImageQueue({list,limit,run,onError,maxConcurrent=6}){
 const active=new Map();
 function wake(){
  while(active.size<maxConcurrent){
   const counts=new Map();for(const owner of active.values())counts.set(owner,(counts.get(owner)||0)+1);
   const next=list().find(v=>!active.has(v.key)&&(counts.get(v.userId)||0)<limit(v.userId));
   if(!next)break;
   active.set(next.key,next.userId);
   Promise.resolve().then(()=>run(next)).catch(error=>onError(error,next)).finally(()=>{active.delete(next.key);wake();});
  }
 }
 return {wake};
}
