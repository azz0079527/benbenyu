export function recoverVisualTasks(store){
 for(const task of store.list('visualTasks')){
  if(task.status!=='running')continue;
  if(task.ownerPid&&task.ownerPid!==process.pid){try{process.kill(task.ownerPid,0);continue;}catch(error){if(error.code!=='ESRCH')continue;}}
  const charge=store.list('pointReservations').find(r=>r.reference===task.reference&&r.userId===task.userId&&r.feature===task.feature&&r.status==='consumed');
  const completedAt=charge?.settledAt||new Date().toISOString();
  store.put('visualTasks',{...task,status:charge?'succeeded':'failed',reservationId:charge?.id,completedAt,updatedAt:completedAt,...(!charge?{error:'服务重启导致视觉方向生成中断，请核对后重新生成。'}:{error:''})});
 }
}
export function visualTaskRows(store){return store.list('visualTasks').map(t=>{
 const r=t.reservationId?store.get('pointReservations',t.reservationId):null;
 return {...t,kind:'text',taskType:'text',title:'视觉方向分析',model:t.pricing.model,points:r?.cost||0,billingStatus:r?.status||'not_charged',reservedPoints:0};
});}
