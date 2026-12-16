import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {appearanceImageMaxEdge} from './appearance-image.mjs';
import {cardsDefault} from './model-reasoning.mjs';
import {cachedPlanSources} from './copy-provenance.mjs';

const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const now=()=>new Date().toISOString();
// Original sets only. Each paid result is committed with its consumption, never
// with the final HTTP status of a later step (or a browser connection).
export function createSetsPlanningSteps({store,management,context,cfg,rawTextPlan,find}){
 const get=id=>{const p=find('projects',id);if(p.kind!=='sets')throw Error('子步骤仅用于原电商套图');return p;};
 const consumed=id=>management.store.get('pointReservations',id)?.status==='consumed';
 function reserve(req,p,key,settings){
  get(p.id);
  const r=management.reserve(req.actor.id,'text_plan',`${p.id}:${key}:${randomUUID()}`,{model:settings.textModel,resolution:'text',module:'sets',projectId:p.id});
  const ctx=context.getStore();ctx.textReservations??=[];ctx.textReservations.push(r.id);ctx.durableTextReservations??=new Set();ctx.durableTextReservations.add(r.id);
  return r;
 }
 const invoke=(r,settings,p,prompt,assets,options)=>management.costs.run({userId:r.userId,feature:'text_plan',tool:settings.apiTool,module:'sets',projectId:p.id,model:settings.textModel,resolution:'text',reference:r.id},()=>rawTextPlan(settings,prompt,assets,undefined,options));
 async function text(req,p,key,prompt,assets,parse=out=>out,{force=false,cacheContext,onStreamText}={}){
  get(p.id);const settings=cfg(key==='strategy'?'strategy':'plan'),inputs=await Promise.all(assets.map(async a=>({id:a.id,hash:a.contentHash||(a.diskPath?createHash('sha256').update(await readFile(a.diskPath)).digest('hex'):a.filename)})));
  const cardOptions=key==='cards'?{appearanceMaxEdge:appearanceImageMaxEdge}:undefined;
  const deps=fingerprint({version:1,cacheContext,cardOptions,defaultEffort:key==='cards'?cardsDefault(settings.textModel):undefined,prompt,assets:inputs,model:settings.textModel,modelId:settings.textModelId,endpoint:settings.baseUrl,maxOutputTokens:settings.textOutputTokens,reasoningEffort:settings.reasoningEffort,stageReasoning:settings.setsReasoning?.[key]??'inherit'});
  const cached=get(p.id).planningSteps?.[key];
  if(!force&&cached?.status==='succeeded'&&cached.fingerprint===deps&&cached.result&&consumed(cached.reservationId))return key==='cards'?cachedPlanSources(cached):cached.result;
  const r=reserve(req,p,key,settings);
  const capture=key==='photographyPrinciples'||key==='photographyTasks'||key==='cards';let rawResponse,parsedResponse;
  try{
   const options={stage:key,onStreamText,...cardOptions,...(capture?{onRawResponse:body=>{rawResponse=body;}}:{}),...(key==='cards'&&settings.textModel==='doubao-seed-2-1-pro-260915'?{maxAnswerTokens:16384}:{})};
   parsedResponse=await invoke(r,settings,p,prompt,assets,options);
   let result;
   try{result=parse(parsedResponse);}catch(error){error.photographyRejected=true;throw error;}
   store.transaction(()=>{const latest=get(p.id);store.put('projects',{...latest,planningSteps:{...latest.planningSteps,[key]:{status:'succeeded',fingerprint:deps,reservationId:r.id,result,persistedAt:now()}}});management.settle(r.id,true);});
   return result;
  }catch(error){
   if(capture&&(error.photographyRejected||error.code?.startsWith('MODEL_JSON_')||(rawResponse!==undefined&&parsedResponse===undefined))){
    const validation=error.validation||{field:'$',fragment:rawResponse??JSON.stringify(parsedResponse)??'[response unavailable]'};
    store.put(key==='cards'?'planningRejections':'photographyRejections',{id:randomUUID(),projectId:p.id,userId:req.actor.id,stage:key,reservationId:r.id,createdAt:now(),
     rawResponse:rawResponse??null,parsedResponse:parsedResponse??null,responseUnavailable:rawResponse===undefined,
     field:validation.field,fragment:validation.fragment,validation,code:error.code||(key==='cards'?'PLAN_STRUCTURE_INVALID':'PHOTOGRAPHY_STRUCTURE_INVALID'),message:error.message});
   }
   management.recordFailure(r.id,error);management.settle(r.id,false);throw error;
  }
 }
 return {text};
}
