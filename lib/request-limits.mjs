// Per-process token buckets. Network-wide protection belongs at the edge.
export function createRequestLimits({enabled=true,now=Date.now,maxEntries=20000,limits={}}={}){
 const policies={ip:{capacity:240,perMinute:1200},auth:{capacity:30,perMinute:30},user:{capacity:100,perMinute:300},write:{capacity:40,perMinute:120},model:{capacity:4,perMinute:12},...limits};
 const buckets=new Map();let nextSweep=0;
 function consume(groups){
  if(!enabled)return;
  const time=now();
  if(time>=nextSweep){for(const [key,b] of buckets)if(time-b.last>=Math.max(60000,b.capacity/b.rate))buckets.delete(key);nextSweep=time+10000;}
  const pending=[];let retry=0;
  for(const [group,key] of groups){
   const policy=policies[group],id=group+':'+key,old=buckets.get(id),rate=policy.perMinute/60000;
   if(!old&&buckets.size+pending.filter(x=>x.fresh).length>=maxEntries){retry=Math.max(retry,10);continue;}
   const tokens=old?Math.min(policy.capacity,old.tokens+Math.max(0,time-old.last)*rate):policy.capacity;
   if(tokens<1)retry=Math.max(retry,Math.ceil((1-tokens)/rate/1000));
   pending.push({id,tokens,last:time,rate,capacity:policy.capacity,fresh:!old});
  }
  if(retry)throw Object.assign(new Error('请求过于频繁，请稍后重试。'),{status:429,retryAfter:Math.max(1,retry)});
  for(const b of pending)buckets.set(b.id,{...b,tokens:b.tokens-1});
 }
 return {
  beforeAuth(req,p,ip){if(p.startsWith('/api/'))consume([['ip',ip],...(p.startsWith('/api/auth/')&&req.method==='POST'?[['auth',ip]]:[])]);},
  afterAuth(req,p){
   if(!req.actor||!p.startsWith('/api/'))return;
   const groups=[['user',req.actor.id]];
   if(!['GET','HEAD','OPTIONS'].includes(req.method)){
    groups.push(['write',req.actor.id]);
    if(/\/(?:strategy|plan|visual|analyze|generate|generate-one|retry|test|research|recommend-skus|rewrite-sku-task|review-marketing|visual-review|edit-text|edit-image)(?:\/|$)/.test(p))groups.push(['model',req.actor.id]);
   }
   consume(groups);
  }
 };
}
