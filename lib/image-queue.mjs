export const MAX_USER_IMAGE_CONCURRENCY=6;
export function imageConcurrency(user,fallback=1){
 const n=user?.imageConcurrency;
 return Number.isInteger(n)&&n>=1&&n<=MAX_USER_IMAGE_CONCURRENCY?n:fallback;
}
// One shared pool for all image features. Reserve slots synchronously so repeated
// wake-ups cannot submit a queued task twice, even before run() changes its status.
export function createImageQueue({list,limit,run,onError,maxConcurrent=6,startInterval=0}){
 const active=new Map(),lastStarted=new Map();
 let timer;
 function wake(){
  clearTimeout(timer);
  timer=undefined;
  let wait=Infinity;
  while(active.size<maxConcurrent){
   const counts=new Map();
   for(const owner of active.values())counts.set(owner,(counts.get(owner)||0)+1);
   const now=performance.now();
   const next=list().find(entry=>{
    if(active.has(entry.key)||(counts.get(entry.userId)||0)>=limit(entry.userId,entry))return false;
    const delay=entry.staggered?(lastStarted.get(entry.userId)??-Infinity)+startInterval-now:0;
    if(delay<=0)return true;
    wait=Math.min(wait,delay);
    return false;
   });
   if(!next)break;
   active.set(next.key,next.userId);
   if(next.staggered)lastStarted.set(next.userId,now);
   Promise.resolve().then(()=>run(next)).catch(error=>onError(error,next)).finally(()=>{active.delete(next.key);wake();});
  }
  for(const [owner,startedAt] of lastStarted)if(performance.now()-startedAt>=startInterval)lastStarted.delete(owner);
  if(active.size<maxConcurrent&&Number.isFinite(wait))timer=setTimeout(wake,Math.max(1,Math.ceil(wait)));
 }
 return {wake};
}
