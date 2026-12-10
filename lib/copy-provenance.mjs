import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const incidents=new Map(JSON.parse(readFileSync(new URL('./copy-incidents.json',import.meta.url),'utf8')).map(x=>[x.cardId,x]));
export const promptFingerprint=value=>createHash('sha256').update(String(value??'')).digest('hex');
const clone=value=>structuredClone(value);
const fail=message=>{throw Object.assign(new Error(message),{status:409,code:'COPY_REVIEW_STALE'});};
export function newPlanSource(version,prompt){
 return {version,kind:'generated',originalPrompt:String(prompt??''),clauses:[],evidence:'parsed-planning-result'};
}
// Call only on server-owned cards or trusted planning results. Client metadata is
// stripped at the save boundary by protectCopyCards before being persisted.
export function copyMetadata(card){
 const source=card.copySource??incidents.get(card.id)??{version:'unknown:'+card.id,kind:'unknown',originalPrompt:null,clauses:[],evidence:'unresolved-legacy-source'};
 const copySource=clone(source),review=card.copyReview;
 const copyReview=review?.sourceVersion===copySource.version&&review?.promptHash===promptFingerprint(card.prompt)&&review?.prompt===card.prompt?clone(review):null;
 return {copySource,copyReview};
}
export function protectCopyCards(cards,previous){
 return cards.map(card=>{
  const old=previous.cards?.find(x=>x.id===card.id);
  // Incoming metadata is never an authority, including a newly supplied ID.
  const meta=copyMetadata(old??{id:card.id,prompt:card.prompt});
  if(meta.copyReview?.prompt!==card.prompt)meta.copyReview=null;
  return {...card,...meta};
 });
}
export function copyConflict(card){
 const {copySource:source,copyReview:review}=copyMetadata(card);
 const clauses=source.clauses.filter(fragment=>String(card.prompt??'').includes(fragment));
 if(clauses.length)return {reason:'recorded_no_text_conflict',fragment:clauses.join('；'),message:'正文包含已确认禁字片段：'+clauses.join('；')};
 if(source.kind==='generated')return null;
 if(review)return null;
 return {reason:'copy_review_required',fragment:card.prompt??'',message:'禁字诊断待复核：旧来源或来源不明，须确认当前正文已删除禁字要求'};
}
export function copyReviewState(project){
 if(project.kind!=='sets')fail('仅支持常规电商套图。');
 return {updatedAt:project.updatedAt,cards:project.cards.map(card=>{
  const {copySource,copyReview}=copyMetadata(card);
  return {cardId:card.id,sourceVersion:copySource.version,sourceKind:copySource.kind,originalPrompt:copySource.originalPrompt,clauses:copySource.clauses,prompt:card.prompt,promptHash:promptFingerprint(card.prompt),review:copyReview,diagnosis:copyConflict(card)};
 })};
}
export function confirmCopyReview(project,request,actorId,timestamp=new Date().toISOString()){
 if(project.kind!=='sets'||project.planningStatus==='running'||request.updatedAt!==project.updatedAt)fail('企划已更新，请重新复核。');
 const card=project.cards.find(x=>x.id===request.cardId);if(!card)fail('卡片不存在。');
 const meta=copyMetadata(card);
 if(request.confirmed!==true||!actorId)fail('请明确确认当前正文已删除禁字要求。');
 if(request.sourceVersion!==meta.copySource.version||typeof request.prompt!=='string'||request.prompt!==card.prompt||request.promptHash!==promptFingerprint(card.prompt))fail('来源或正文已改变，请重新复核。');
 if(meta.copySource.clauses.some(fragment=>card.prompt.includes(fragment)))fail('正文仍包含已确认禁字片段，不能确认放行。');
 const next={...card,...meta,copyReview:{sourceVersion:meta.copySource.version,prompt:card.prompt,promptHash:promptFingerprint(card.prompt),confirmedBy:actorId,confirmedAt:timestamp}};
 return {...project,cards:project.cards.map(c=>c.id===card.id?next:c),updatedAt:timestamp};
}
export function cachedPlanSources(step){
 // A cache read is not a new plan. Legacy cached cards remain conservative.
 if(!Array.isArray(step.result?.cards))return step.result;
 return {...step.result,cards:step.result.cards.map(card=>({...card,...copyMetadata(card)}))};
}
export function finalPlanSources(plan){
 // Invoked only after every planning stage and final concurrency check.
 return {...plan,cards:plan.cards.map(card=>({...card,...copyMetadata(card)}))};
}
