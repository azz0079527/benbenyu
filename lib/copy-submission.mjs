import {assertSetsCopyReady,setsCopy,copyFields} from './sets-copy.mjs';
import {copyMetadata} from './copy-provenance.mjs';
const fail=(message,status=409)=>{throw Object.assign(new Error(message),{status});};
const sameIds=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(id=>b.includes(id));
// Resolves the actual submission set once; no mutations or fee operations.
export function prepareCopySubmission(project,body,{missingMainIds}={}){
 project={...project,cards:project.cards.map(c=>({...c,...copyMetadata(c)}))};
 const review=body.reviewedCopy===undefined&&body.reviewedMainCopy!==undefined?{...body.reviewedMainCopy,role:'main'}:body.reviewedCopy;
 const requested=body.cardIds;
 if(requested!==undefined&&(!Array.isArray(requested)||!requested.length||new Set(requested).size!==requested.length||requested.some(id=>!project.cards.some(c=>c.id===id&&c.selected))))fail('请选择当前企划中已勾选的任务。',400);
 if(review===undefined){
  const cards=project.cards.filter(c=>c.selected&&(!requested||requested.includes(c.id)));
  if(!cards.length)fail('请勾选要提交的任务。',400);
  assertSetsCopyReady(project,cards);
  return {target:project,cardIds:cards.map(c=>c.id),reviewed:false};
 }
 if(project.kind!=='sets'||!review||!['main','detail','all'].includes(review.role)||!Array.isArray(review.cards))fail('文案核对数据无效。',400);
 if(review.updatedAt!==project.updatedAt||project.planningStatus==='running')fail('企划已更新，请重新核对文案。');
 const ids=review.cards.map(x=>x?.id);
 if(!ids.length||new Set(ids).size!==ids.length)fail('核对卡片不能为空或重复。');
 if(requested&&!sameIds(requested,ids))fail('提交卡片与核对卡片不一致，请重新核对。');
 const eligible=project.cards.filter(c=>c.selected&&(review.role==='all'||c.outputKind===review.role)&&(!(review.role==='main'&&review.onlyMissingMains===true)||missingMainIds?.includes(c.id)));
 const expected=requested?eligible.filter(c=>requested.includes(c.id)):eligible;
 if(!sameIds(expected.map(c=>c.id),ids))fail('已选任务已变化，请重新核对。');
 const byId=new Map(review.cards.map(x=>[x.id,x.copy]));
 // Build all candidates before content checks. Nothing is partially persisted.
 const cards=project.cards.map(card=>{
  if(!byId.has(card.id))return card;
  const copy=byId.get(card.id);
  if(!copy||copyFields.some(k=>typeof copy[k]!=='string'||copy[k].length>2000))fail('文案字段无效。',400);
  return {...card,lockedCopy:Object.fromEntries(copyFields.map(k=>[k,copy[k].trim()])),copyLocked:true};
 });
 const selected=cards.filter(c=>ids.includes(c.id));
 assertSetsCopyReady(project,selected);
 const normalized=new Map(selected.map(c=>[c.id,{...c,lockedCopy:setsCopy(project,c)}]));
 return {target:{...project,setsCopyWorkflow:true,cards:cards.map(c=>normalized.get(c.id)||c)},cardIds:ids,reviewed:true};
}
