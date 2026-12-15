// The browser resolves a summary before opening an editor. Retain selection,
// library and project-space fields without shipping every project's plan.
export function projectSummary(row){
 const {id,kind,name,product,assetIds,projectSpaceId,updatedAt,createdAt,workspaceClosed,workspaceReset,
   planningStatus,planningStartedAt,mode,analysisSource,planSource,retainedForExploration,explorationSourceId}=row;
 return {id,kind,name,product,assetIds,projectSpaceId,updatedAt,createdAt,workspaceClosed,workspaceReset,
   planningStatus,planningStartedAt,mode,analysisSource,planSource,retainedForExploration,explorationSourceId,
   summaryOnly:true,cardCount:row.cards?.length||0};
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
