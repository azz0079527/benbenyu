// Only the main client opts in. The editor always receives complete projects.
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
