import {workspaceRow} from './workspace-view.mjs';
import {batchSummary} from './gallery.mjs';

export function setsRequest(params){
 const n=Number(params.get('setsPage'));
 return {page:Number.isSafeInteger(n)&&n>0?n:1,space:params.get('setsSpace')||'',examples:params.get('setsExamples')==='1'};
}

// Cover the list with small fields. Never decode prompts or batch snapshots to locate a page.
export function createSetsReader(db){
 const columns={
  jobs:['projectId','batchId','cardId','createdAt','status','mode','kind','visualReview.status'],
  batches:['projectId','createdAt','snapshot.kind'],
  projects:['kind','projectSpaceId']
 };
 const queries=Object.entries(columns).map(([kind,fields])=>{
  const extract=field=>"json_extract(body,'$."+field+"')";
  const index='sets_list_'+kind;
  db.exec(`CREATE INDEX IF NOT EXISTS ${index} ON records(json_extract(body,'$.userId'),id,${fields.map(extract)}) WHERE kind='${kind}'`);
  const sql=`SELECT id,${fields.map(f=>extract(f)+' AS '+f.replace('.','_'))} FROM records INDEXED BY ${index} WHERE kind='${kind}'`;
  return [db.prepare(sql+' ORDER BY rowid DESC'),db.prepare(sql+" AND json_extract(body,'$.userId')=? ORDER BY rowid DESC")];
 });
 return (request,owner)=>selectSets(request,...queries.map(([all,own])=>owner===null?all.all():own.all(owner)));
}

// Reuse the covering indexes above. Both sides must belong to the requesting user.
export function createAplusReader(db){
 const readers=['jobs','batches'].map(kind=>{
  function prepare(owned){
   const owner=owned?" AND json_extract(body,'$.userId')=:owner":"";
   return db.prepare("SELECT id FROM records INDEXED BY sets_list_"+kind+
    " WHERE kind='"+kind+"'"+owner+" AND json_extract(body,'$.projectId') IN ("+
    "SELECT id FROM records INDEXED BY sets_list_projects WHERE kind='projects'"+
    owner+" AND json_extract(body,'$.kind')='aplus') ORDER BY rowid DESC");
  }
  const all=prepare(false),own=prepare(true);
  return owner=>[kind,new Set((owner===null?all.all():own.all({owner})).map(r=>r.id))];
 });
 return owner=>Object.fromEntries(readers.map(read=>read(owner)));
}

function progress(jobs){
 const running=jobs.filter(j=>j.status==='running'||j.status==='queued');
 const ids=new Set(running.length?running.map(j=>j.batchId):[jobs.reduce((a,b)=>String(a.createdAt)>String(b.createdAt)?a:b).batchId]);
 const selected=jobs.filter(j=>ids.has(j.batchId));
 return {running:running.length,total:selected.length,done:selected.filter(j=>['succeeded','failed'].includes(j.status)).length,failed:selected.filter(j=>j.status==='failed').length};
}

function selectSets({page,space,examples},jobs,batches,projects){
 const byId=rows=>new Map(rows.map(row=>[row.id,row]));
 const project=byId(projects),batch=byId(batches);
 const visible=row=>project.get(row.projectId)?.kind!=='setsLab';
 const activity=[],feedback=[];
 let active=false;
 for(const [projectId,rows] of Map.groupBy(jobs.filter(visible),j=>j.projectId)){
  const p=project.get(projectId);
  if(rows.some(j=>j.visualReview_status==='running'||['queued','running'].includes(j.status)))active=true;
  if(p?.kind!=='sets')continue;
  const summary=progress(rows);
  activity.push({projectId,createdAt:rows.reduce((t,j)=>j.createdAt>t?j.createdAt:t,''),status:summary.running?'running':'succeeded'});
  feedback.push({projectId,...summary});
  for(const [cardId,items] of Map.groupBy(rows,j=>j.cardId))if(cardId)feedback.push({projectId,cardId,...progress(items)});
 }
 for(const [projectId,items] of Map.groupBy(batches.filter(b=>project.get(b.projectId)?.kind==='sets'),b=>b.projectId)){
  activity.push({projectId,createdAt:items.reduce((t,b)=>b.createdAt>t?b.createdAt:t,'')});
 }
 const matches=jobs.filter(j=>{
  const p=project.get(j.projectId),b=batch.get(j.batchId);
  return visible(j)&&(!b||visible(b))&&(b?.snapshot_kind||p?.kind||j.kind)==='sets'&&
   (j.mode==='demo')===examples&&(!space||p?.projectSpaceId===space);
 }).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 // Unknown batch IDs are individual legacy tasks, including missing batch IDs.
 const groups=Map.groupBy(matches,j=>batch.has(j.batchId)?j.batchId:j);
 const count=groups.size,size=15;
 page=examples?1:Math.min(page,Math.max(1,Math.ceil(count/size)));
 const selected=Array.from(groups.values()).slice((page-1)*size,examples?undefined:page*size).flat();
 const ids=new Set(selected.map(j=>j.id)),batchIds=new Set(selected.map(j=>j.batchId));
 return {setsPage:{count,page,size,space,examples,activity,feedback,active},
  children:Map.groupBy(jobs.filter(j=>batchIds.has(j.batchId)),j=>j.batchId),
  jobs:jobs.filter(j=>ids.has(j.id)).map(j=>j.id),batches:batches.filter(b=>batchIds.has(b.id)).map(b=>b.id)};
}

export function setsRows(store,selection){
 const jobs=selection.jobs.map(id=>store.get('jobs',id)).filter(Boolean).map(j=>workspaceRow('home','jobs',j));
 const batches=selection.batches.map(id=>store.get('batches',id)).filter(Boolean)
  .map(b=>workspaceRow('compact','batches',batchSummary(b,selection.children.get(b.id)||[])));
 return {jobs,batches};
}
