// The browser resolves a summary before opening an editor. Retain selection,
// library and project-space fields without shipping every project's plan.
export function projectSummary(row){
 const {id,kind,name,product,assetIds,projectSpaceId,updatedAt,createdAt,workspaceClosed,workspaceReset,
   planningStatus,planningStartedAt,mode,analysisSource,planSource,retainedForExploration,explorationSourceId}=row;
 return {id,kind,name,product,assetIds,projectSpaceId,updatedAt,createdAt,workspaceClosed,workspaceReset,
   planningStatus,planningStartedAt,mode,analysisSource,planSource,retainedForExploration,explorationSourceId,
   summaryOnly:true,cardCount:row.cards?.length||0};
}

// SQLite -> returns JSON text, preserving explicit nulls separately from absent keys.
// Column names and paths are fixed by the projections below.
function prepareRows(db,kind,columns){
 const sql="SELECT "+columns+" FROM records WHERE kind='"+kind+"'";
 const all=db.prepare(sql+' ORDER BY rowid DESC');
 const owned=db.prepare(sql+" AND json_extract(body,'$.userId')=? ORDER BY rowid DESC");
 return owner=>owner===null?all.all():owned.all(owner);
}
const fields=(keys,path='$')=>keys.map(k=>"body -> '"+path+"."+k+"' AS "+k).join(',');
const readFields=(row,keys)=>{
 const value={};
 for(const key of keys)if(row[key]!==null)value[key]=JSON.parse(row[key]);
 return value;
};

export function createSummaryReader(db){
 const keys=Object.keys(projectSummary({})).filter(k=>k!=='cardCount'&&k!=='summaryOnly');
 const rows=prepareRows(db,'projects',fields(keys)+",json_array_length(body,'$.cards') AS cardCount");
 return owner=>rows(owner).map(row=>({...readFields(row,keys),summaryOnly:true,cardCount:row.cardCount||0}));
}

// Avoid decoding full plans, prompts and snapshots on the home page.
export function createHomeReader(db){
 const projectKeys=Object.keys(workspaceRow('home','projects',{}));
 const projects=prepareRows(db,'projects',fields(projectKeys));
 function nested(kind,key,keys,omit=[]){
  const path='$.'+key;
  const paths=[...omit,key].map(k=>"'$."+k+"'").join(',');
  const rows=prepareRows(db,kind,"json_remove(body,"+paths+") AS rest, "+
   "CASE WHEN json_type(body,'"+path+"')='object' THEN '{}' ELSE body -> '"+path+"' END AS part, "+fields(keys,path));
  return owner=>rows(owner).map(row=>{
   const value=JSON.parse(row.rest);
   if(row.part!==null)value[key]=JSON.parse(row.part)&&readFields(row,keys);
   return value;
  });
 }
 const jobs=nested('jobs','task',['typeId','referenceAssetIds'],['prompt','globalVisualDirection','execution']);
 const batches=nested('batches','snapshot',['kind','name','product']);
 return owner=>({projects:projects(owner).map(row=>readFields(row,projectKeys)),jobs:jobs(owner),batches:batches(owner)});
}

export function workspaceRow(view,kind,row){
 if(view==='full')return row;
 if(kind==='projects'&&view==='home'){
  const {id,kind,name,product,updatedAt,planningStatus}=row;
  return {id,kind,name,product,updatedAt,planningStatus};
 }
 if(kind==='jobs'){
  const {prompt,globalVisualDirection,execution,task,...job}=row;
  if(view==='home'||(task?.typeId&&task?.referenceAssetIds&&!task.sourceId)){
   return {...job,task:task&&{typeId:task.typeId,referenceAssetIds:task.referenceAssetIds}};
  }
  return {...job,task};
 }
 if(kind==='batches'&&row.snapshot){
  const {kind,name,product,cards}=row.snapshot;
  // The two standalone editing modules read their own snapshot settings.
  if(view!=='home'&&(row.snapshot.replica||row.snapshot.anyedit))return row;
  const snapshot={kind,name,product};
  if(view!=='home'&&kind==='sets'&&Array.isArray(cards))snapshot.cards=cards.map(c=>({id:c.id}));
  return {...row,snapshot};
 }
 return row;
}
