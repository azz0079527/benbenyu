// A fresh workspace must never carry product-specific analysis from the last run.
export function completedSetsWorkspace(p,jobs,batches){
 if(p.kind!=='sets'||p.setsPlanNeedsReview||p.planningStatus==='running'||p.strategyTiming?.status==='running'||p.analysisTiming?.status==='running'||p.visualTiming?.status==='running'||!p.cards?.length)return false;
 const own=jobs.filter(j=>j.projectId===p.id);
 if(!own.length||own.some(j=>j.status!=='succeeded'))return false;
 const latest=batches.filter(b=>b.projectId===p.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 if(!latest?.snapshot)return false;
 for(const key of ['product','brief','material','temperatureRange','style','assetIds','assetPurposes','skus','multiSku','selectedStyleDirectionId','globalVisualDirection']){
  if(JSON.stringify(p[key])!==JSON.stringify(latest.snapshot[key]))return false;
 }
 const selected=p.cards.filter(c=>c.selected!==false);
 return selected.length>0&&selected.every(c=>{
  const saved=latest.snapshot.cards?.find(s=>s.id===c.id);
  return saved?.prompt===c.prompt&&own.filter(j=>j.cardId===c.id).length>=(Number(c.imgNum)||1);
 });
}
export function nextSetsWorkspaceInput(p){
 const keys=['market','platform','language','globalImageModel','resolution','mainRatio','detailRatio','ratio','quality','executionMode','planningMode','count','mainCount','detailCount','freeTypes','directionCounts','categoryTemplate','mode','visualReviewEnabled'];
 const settings=Object.fromEntries(keys.filter(k=>p[k]!==undefined).map(k=>[k,structuredClone(p[k])]));
 // Custom directions can contain the previous product's copy and visual brief.
 if(settings.freeTypes)settings.freeTypes=settings.freeTypes.filter(t=>t.typeId!=='custom');
 return {...settings,kind:'sets',name:'未命名商品企划',product:'',brief:'',style:'',material:'',temperatureRange:'',assetIds:[],cards:[],workspaceReset:true};
}
