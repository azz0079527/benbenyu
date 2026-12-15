import {workspaceRow} from './workspace-view.mjs';
import {batchSummary} from './gallery.mjs';

const active=`((kind='jobs' AND (json_extract(body,'$.status') IN ('queued','running') OR json_extract(body,'$.visualReview.status')='running'))
  OR (kind='projects' AND json_extract(body,'$.planningStatus')='running'))`;
const sizes={projects:12,plans:12,batches:5,jobs:24};
export function historyRequest(params){
 const status=params.get('status');
 const pages={};
 for(const key of Object.keys(sizes)){
  const n=Number(params.get(key));
  pages[key]=Number.isSafeInteger(n)&&n>=0?n:0;
 }
 return {pages,status:['running','queued','succeeded','failed'].includes(status)?status:'all'};
}

export function createHistoryReader(db){
 db.exec(`
  CREATE INDEX IF NOT EXISTS history_children ON records(kind,json_extract(body,'$.projectId'),json_extract(body,'$.userId'),json_extract(body,'$.status'),id)
   WHERE kind IN ('jobs','batches');
  CREATE INDEX IF NOT EXISTS history_projects ON records(json_extract(body,'$.kind'),json_extract(body,'$.userId'),json_extract(body,'$.updatedAt'),id,
   json_array_length(body,'$.cards'),json_extract(body,'$.retainedForExploration'),json_extract(body,'$.explorationSourceId')) WHERE kind='projects';
  CREATE INDEX IF NOT EXISTS history_active ON records(kind,json_extract(body,'$.userId')) WHERE ${active};
 `);
 return function readHistory({pages,status},owner){
  const own=alias=>owner===null?'1':`json_extract(${alias}.body,'$.userId')=$owner`;
  const args=owner===null?{}:{$owner:owner};
  const visible=`r.kind IN ('jobs','batches') AND coalesce(json_extract(r.body,'$.projectId'),'') NOT IN
    (SELECT p.id FROM records p INDEXED BY history_projects WHERE p.kind='projects' AND ${own('p')} AND json_extract(p.body,'$.kind')='setsLab')`;
  const generated=`r.id IN (SELECT coalesce(json_extract(c.body,'$.projectId'),'') FROM records c INDEXED BY history_children WHERE c.kind IN ('jobs','batches') AND ${own('c')})`;
  const project=`r.kind='projects' AND json_extract(r.body,'$.kind') IS NOT 'setsLab'`;
  const order="json_extract(r.body,'$.updatedAt') DESC,r.rowid DESC";
  const selectors={
   projects:[project+' AND '+generated,order],
   plans:[project+` AND json_extract(r.body,'$.kind')='sets' AND json_array_length(r.body,'$.cards')>0 AND (json_extract(r.body,'$.retainedForExploration') OR length(json_extract(r.body,'$.explorationSourceId'))>0) AND NOT ${generated}`,order],
   batches:["r.kind='batches' AND "+visible],
   jobs:["r.kind='jobs' AND "+visible+(status==='all'?'':" AND json_extract(r.body,'$.status')=$status")]
  };
  const result={};
  for(const [key,[where,sort='r.rowid DESC']] of Object.entries(selectors)){
   const index=key==='projects'||key==='plans'?'history_projects':'history_children';
   const clause=' FROM records r INDEXED BY '+index+' WHERE '+own('r')+' AND '+where;
   const values=key==='jobs'&&status!=='all'?{...args,$status:status}:args;
   const count=db.prepare('SELECT count(*) AS n'+clause).get(values).n;
   const size=sizes[key],page=Math.max(0,Math.min(pages[key],Math.ceil(count/size)-1));
   const ids=db.prepare('SELECT r.id'+clause+' ORDER BY '+sort+' LIMIT ? OFFSET ?').all(values,size,page*size).map(row=>row.id);
   result[key]={ids,count,page,size};
  }
  result.active=!!db.prepare(`SELECT 1 FROM records r INDEXED BY history_active WHERE ${own('r')} AND ${active} LIMIT 1`).get(args);
  return result;
 };
}

// Resolve related records through the same permission checks as ordinary reads.
export function historyState(store,request,assetView){
 const history=store.historyPage(request);
 const projects=new Set([...history.projects.ids,...history.plans.ids]);
 const assets=new Set(),jobs=new Map(),batches=new Map();
 const addJob=j=>{
  if(!j||jobs.has(j.id))return;
  jobs.set(j.id,workspaceRow('workspace','jobs',j));
  projects.add(j.projectId);
  if(j.resultId)assets.add(j.resultId);
  for(const id of j.task?.referenceAssetIds||j.assetIds||[])assets.add(id);
 };
 const batchIds=new Set(history.batches.ids);
 for(const id of history.jobs.ids){
  const job=store.get('jobs',id);
  addJob(job);
  if(job?.batchId)batchIds.add(job.batchId);
 }
 for(const id of batchIds){
  const b=store.get('batches',id);
  if(!b)continue;
  const children=store.batchJobs(id);
  children.forEach(addJob);
  projects.add(b.projectId);
  batches.set(id,workspaceRow('home','batches',batchSummary(b,children)));
 }
 const summaries=[];
 for(const id of projects){
  const p=id&&store.get('projects',id);
  if(!p)continue;
  const {kind,name,product,updatedAt,mode,analysisSource,planSource,planningStatus}=p;
  const assetIds=(p.assetIds||[]).slice(0,1);
  if(assetIds.length)assets.add(assetIds[0]);
  summaries.push({id,kind,name,product,updatedAt,mode,analysisSource,planSource,planningStatus,assetIds,cardCount:p.cards?.length||0});
 }
 const images=[];
 for(const id of assets){
  const a=id&&store.get('assets',id);
  if(a&&!a.deleted)images.push(assetView(a));
 }
 return {history,projects:summaries,jobs:[...jobs.values()],batches:[...batches.values()],assets:images};
}
