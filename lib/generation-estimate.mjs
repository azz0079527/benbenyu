export function estimateGeneration(project,settings,quote,imageDetails,jobs,batches,reservations){
 const cards=(project.cards||[]).filter(c=>c.selected!==false),ids=new Set(cards.map(c=>c.id));
 const imageCount=cards.reduce((n,c)=>n+(Number(c.imgNum)||1),0);
 const expected=project.mode==='demo'?0:cards.reduce((n,c)=>n+quote('image_'+project.kind,imageDetails({...c,model:c.model||project.globalImageModel||settings.imageModel},project)).cost*(Number(c.imgNum)||1),0);
 const latest=batches.filter(b=>b.projectId===project.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
 const selectedJobs=jobs.filter(j=>j.batchId===latest?.id&&j.projectId===project.id&&ids.has(j.cardId)),jobIds=new Set(selectedJobs.map(j=>j.id));
 const actual=reservations.filter(r=>r.status==='consumed'&&String(r.reference).startsWith('jobs:')&&jobIds.has(String(r.reference).split(':')[1])).reduce((n,r)=>n+r.cost,0);
 return {imageCount,taskCount:cards.length,expected,actual,scope:'最近一批所选任务 · 仅生图',pending:selectedJobs.filter(j=>['queued','running'].includes(j.status)).length};
}
