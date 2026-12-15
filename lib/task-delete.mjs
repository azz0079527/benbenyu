const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
function references(value,id){
  if(value===id)return true;
  if(Array.isArray(value))return value.some(v=>references(v,id));
  return value&&typeof value==='object'&&Object.entries(value).some(([k,v])=>k===id||references(v,id));
}
// All mutations are synchronous in one transaction, so the worker cannot start mid-delete.
export function deleteTask(store,kind,id,onAssetDeleted){
  const removed=[];
  const result=store.transaction(()=>{
    if(!store.get(kind,id))fail(404,'任务不存在或已删除。');
    const jobs=kind==='batches'?store.list('jobs').filter(j=>j.batchId===id):[store.get('jobs',id)];
    if(jobs.some(j=>['queued','running'].includes(j.status)))fail(409,'任务正在排队或生成中，请等待完成后再删除。');
    const resultIds=[...new Set(jobs.map(j=>j.resultId).filter(Boolean))];
    for(const job of jobs)store.remove('jobs',job.id);
    if(kind==='batches')store.remove('batches',id);
    else {const batchId=jobs[0].batchId;if(batchId&&!store.list('jobs').some(j=>j.batchId===batchId))store.remove('batches',batchId);}
    // Reused output images must remain available to other creations and snapshots.
    const remaining=['projects','jobs','batches','talentJobs','projectSpaces'].flatMap(k=>store.list(k));
    for(const resultId of resultIds){
      const asset=store.get('assets',resultId);
      if(asset&&['ai','demo'].includes(asset.source)&&!remaining.some(v=>references(v,resultId))){
        store.put('assets',{...asset,deleted:true});
        removed.push(asset);
      }
    }
    return {deleted:jobs.length};
  });
  // Cache eviction happens only after the business transaction commits.
  for(const asset of removed)onAssetDeleted?.(asset);
  return result;
}
