const kinds=new Set(['projects','projectSpaces','assets','jobs','batches','talentJobs']);
const fail=()=>{throw Object.assign(new Error('记录不存在或无权访问。'),{status:404});};
export function ownedStore(raw,context){
 const actor=()=>context.getStore()?.req?.actor;
 const allowed=(kind,value,user)=>!value||!kinds.has(kind)||!user||user.role==='admin'||value.userId===user.id||kind==='assets'&&value.id==='sample-product';
 function get(kind,id){const value=raw.get(kind,id);return allowed(kind,value,actor())?value:null;}
 return {...raw,get,
 homeRows(){
   const user=actor();
   if(!user?.id)fail();
   return raw.homeRows(user.role==='admin'?null:user.id);
 },
 projectSummaries(){
   const user=actor();
   if(!user?.id)fail();
   return raw.projectSummaries(user.role==='admin'?null:user.id);
 },
 completionInputs(projectId){
   const user=actor();
   if(!user?.id||!get('projects',projectId))fail();
   return raw.completionInputs(projectId,user.role==='admin'?null:user.id);
 },
 projectActivity(projectId,existsOnly=false){
   const user=actor();
   if(!user?.id||!get('projects',projectId))fail();
   return raw.projectActivity(projectId,user.role==='admin'?null:user.id,existsOnly);
 },
 aplusIds(){
   const user=actor();
   if(!user?.id)fail();
   return raw.aplusIds(user.role==='admin'?null:user.id);
 },
 setsPage(request){
   const user=actor();
   if(!user?.id)fail();
   return raw.setsPage(request,user.role==='admin'?null:user.id);
 },
 historyPage(request){
   const user=actor();
   if(!user?.id)fail();
   return raw.historyPage(request,user.role==='admin'?null:user.id);
 },
 batchJobs(id){const user=actor();return raw.batchJobs(id).filter(job=>allowed('jobs',job,user));},
 queuedImages(kind){
   const user=actor();
   return raw.queuedImages(kind).filter(job=>allowed(kind,job,user));
 },
 list(kind){const user=actor();return raw.list(kind).filter(v=>allowed(kind,v,user));},put(kind,value){
   if(!kinds.has(kind))return raw.put(kind,value);
   const user=actor(),old=raw.get(kind,value.id);if(old&&!allowed(kind,old,user))fail();
   if(user&&kind==='assets'&&value.id==='sample-product'&&user.role!=='admin')fail();
   return raw.put(kind,{...value,userId:old?.userId||user?.id||value.userId||null});
 },remove(kind,id){if(raw.get(kind,id)&&!get(kind,id))fail();return raw.remove(kind,id);}};
}
export function migrateOwnership(raw){
 const admin=raw.list('users').filter(u=>u.role==='admin').sort((a,b)=>a.createdAt.localeCompare(b.createdAt))[0];if(!admin)return;
 raw.transaction(()=>{for(const kind of kinds)for(const value of raw.list(kind))if(!value.userId&&value.id!=='sample-product'){
  const owner=value.projectId?raw.get('projects',value.projectId)?.userId:kind==='assets'?raw.list('jobs').find(j=>j.resultId===value.id)?.userId:null;
  raw.put(kind,{...value,userId:owner||admin.id});
 }});
}
