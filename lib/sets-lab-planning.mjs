import {directions,outputTypes,categoryTemplates,presetPlan} from './gallery.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const integer=(v,fallback)=>Number.isFinite(Number(v))?Math.trunc(Number(v)):fallback;
export function boundedLabCounts(main=1,detail=3){
 let m=Math.max(1,Math.min(22,integer(main,1))),d=Math.max(3,Math.min(24,integer(detail,3)));
 m=Math.max(1,m-Math.max(0,m+d-25));return {mainCount:m,detailCount:d};
}
export function labOutputFields(b,old={}){
 const planningMode=b.planningMode??old.planningMode??'free';if(!['free','smart','category'].includes(planningMode))fail(400,'组图方式无效。');
 const executionMode=b.executionMode??old.executionMode??'confirm';if(executionMode==='quick'&&planningMode!=='free')fail(400,'极速出图仅适用于自由组合。');
 const freeTypes=b.freeTypes??old.freeTypes??[];
 const crossing=old.planningMode==='free'&&planningMode!=='free';
 const sum=kind=>freeTypes.filter(t=>t.outputKind===kind||(outputTypes.find(x=>x.id===t.typeId)?.outputKind===kind)).reduce((n,t)=>n+Number(t.count||0),0);
 const counts=boundedLabCounts(crossing?sum('main'):b.mainCount??old.mainCount,crossing?sum('detail'):b.detailCount??old.detailCount);
 // Keep the non-free counters independently of free-mode derived totals.
 const nonFreeCounts=planningMode==='free'?boundedLabCounts(old.nonFreeCounts?.mainCount??old.mainCount,old.nonFreeCounts?.detailCount??old.detailCount):counts;
 const categoryTemplate=b.categoryTemplate??old.categoryTemplate??'';
 if(categoryTemplate&&!categoryTemplates.some(t=>t.id===categoryTemplate))fail(400,'品类模板不存在。');
 return {planningMode,executionMode,freeTypes,categoryTemplate,...counts,nonFreeCounts};
}
export function requireLabOutputs(p){
 if(p.planningMode==='free'&&!p.freeTypes?.length)fail(400,'请先添加出图类型');
 if(p.planningMode==='category'&&!p.categoryTemplate)fail(400,'请先选择品类模板');
 if(p.planningMode!=='free'&&(p.mainCount<1||p.detailCount<3||p.mainCount+p.detailCount>25))fail(400,'主图至少1张，详情至少3张，合计最多25张。');
}
export const labOutputKey=p=>JSON.stringify([p.planningMode||'free',p.freeTypes||[],p.planningMode==='free'?null:[p.mainCount,p.detailCount],p.categoryTemplate||'',p.globalImageModel||'',p.resolution,p.mainRatio,p.detailRatio,p.executionMode,p.mode]);
export function labPlanSkeleton(p,config){
 requireLabOutputs(p);
 if(p.planningMode==='smart')return {globalVisualDirection:p.style,cards:Array.from({length:p.mainCount+p.detailCount},(_,i)=>{const outputKind=i<p.mainCount?'main':'detail',imgRatio=outputKind==='main'?p.mainRatio:p.detailRatio;return {id:crypto.randomUUID(),typeId:'',title:'待策略分配 · '+(outputKind==='main'?'主图':'详情'),cateName:'待策略分配',outputKind,imgRatio,size:config.sizes[imgRatio+(p.resolution==='1K'?'':'-'+p.resolution)],imgNum:1,model:p.globalImageModel||'',quality:'high',selected:true,referenceAssetIds:p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec'),description:''};})};
 const preset=presetPlan(p,config);
 if(p.planningMode==='category'){
  const template=categoryTemplates.find(t=>t.id===p.categoryTemplate);
  preset.cards=preset.cards.map((c,i)=>{const d=directions.find(d=>d.id===template.directions[i%template.directions.length]);const role=c.outputKind==='main'?'主图':'详情';return {...c,typeId:d.id,title:d.name+' · '+role,name:d.name+' · '+role,cateName:d.name};});
 }
 return preset;
}
export function assignSmartCards(out,p,config){
 const cards=out?.cards;
 if(!Array.isArray(cards)||cards.length!==p.mainCount+p.detailCount||cards.filter(c=>c.outputKind==='main').length!==p.mainCount||cards.filter(c=>c.outputKind==='detail').length!==p.detailCount)fail(502,'返回的主图/详情数量与设置不符');
 return cards.map((c,i)=>{
  const type=outputTypes.find(t=>t.id===c.typeId);if(!type||type.outputKind!==c.outputKind)fail(502,'返回的出图类型与主图/详情角色不符');
  const imgRatio=c.outputKind==='main'?p.mainRatio:p.detailRatio;
  return {id:crypto.randomUUID(),typeId:type.id,title:type.name+' · '+(c.outputKind==='main'?'主图':'详情'),cateName:type.name,outputKind:c.outputKind,imgRatio,size:config.sizes[imgRatio+(p.resolution==='1K'?'':'-'+p.resolution)],quality:'high',imgNum:1,model:p.globalImageModel||'',selected:true,referenceAssetIds:p.assetIds.filter(id=>p.assetPurposes?.[id]!=='spec'),description:c.description};
 });
}
