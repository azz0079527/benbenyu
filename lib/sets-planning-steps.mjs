import {toolSettings} from './tool-models.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {researchKey,researchCacheValid} from './web-research.mjs';

const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const now=()=>new Date().toISOString();
// Original sets only. Each paid result is committed with its consumption, never
// with the final HTTP status of a later step (or a browser connection).
export function createSetsPlanningSteps({store,management,context,cfg,rawTextPlan,find}){
 const get=id=>{const p=find('projects',id);if(p.kind!=='sets')throw Error('子步骤仅用于原电商套图');return p;};
 const consumed=id=>management.store.get('pointReservations',id)?.status==='consumed';
 function reserve(req,p,key){
  get(p.id);
  const r=management.reserve(req.actor.id,'text_plan',`${p.id}:${key}:${randomUUID()}`,{model:cfg(key==='research'?'research':'plan').textModel,resolution:'text'});
  const ctx=context.getStore();ctx.textReservations??=[];ctx.textReservations.push(r.id);ctx.durableTextReservations??=new Set();ctx.durableTextReservations.add(r.id);
  return r;
 }
 const invoke=(r,settings,prompt,assets,options)=>management.costs.run({userId:r.userId,feature:'text_plan',tool:settings.apiTool,model:settings.textModel,resolution:'text',reference:r.id},()=>rawTextPlan(settings,prompt,assets,undefined,options));
 async function text(req,p,key,prompt,assets,parse=out=>out){
  get(p.id);const settings=cfg('plan'),inputs=await Promise.all(assets.map(async a=>({id:a.id,hash:a.contentHash||(a.diskPath?createHash('sha256').update(await readFile(a.diskPath)).digest('hex'):a.filename)})));
  const deps=fingerprint({version:1,prompt,assets:inputs,model:settings.textModel,endpoint:settings.baseUrl,maxOutputTokens:settings.textOutputTokens});
  const cached=get(p.id).planningSteps?.[key];
  if(cached?.status==='succeeded'&&cached.fingerprint===deps&&cached.result&&consumed(cached.reservationId))return cached.result;
  const r=reserve(req,p,key);
  try{
   const options=key==='cards'&&settings.textModel==='doubao-seed-2-1-pro-260915'?{maxAnswerTokens:16384}:undefined;
   const result=parse(await invoke(r,settings,prompt,assets,options));
   store.transaction(()=>{const latest=get(p.id);store.put('projects',{...latest,planningSteps:{...latest.planningSteps,[key]:{status:'succeeded',fingerprint:deps,reservationId:r.id,result,persistedAt:now()}}});management.settle(r.id,true);});
   return result;
  }catch(error){management.settle(r.id,false);throw error;}
 }
 async function research(req,p,run,{force=false}={}){
  get(p.id);if(p.researchEnabled===false)return {status:'disabled',sources:[]};
  const cached=get(p.id).planningSteps?.research;
  if(!force&&cached?.status==='succeeded'&&consumed(cached.reservationId)&&cached.model===cfg('research').textModel&&cached.endpoint===cfg('research').baseUrl&&researchCacheValid({...p,webResearch:cached.result}))return cached.result;
  let reservation;
  try{
   // Old/unpaid results cannot bypass the paid step through the search cache.
   const result=await run({...p,webResearch:null},{force:true,textCall:async(settings,prompt,assets)=>{
    settings=toolSettings(settings,'research');reservation=reserve(req,p,'research');return invoke(reservation,settings,prompt,assets);
   }});
   if(result?.status!=='succeeded'||!reservation){if(reservation)management.settle(reservation.id,false);store.put('projects',{...get(p.id),webResearch:result});return result;}
   store.transaction(()=>{const latest=get(p.id);store.put('projects',{...latest,webResearch:result,planningSteps:{...latest.planningSteps,research:{status:'succeeded',fingerprint:researchKey(p),model:cfg('research').textModel,endpoint:cfg('research').baseUrl,reservationId:reservation.id,result,persistedAt:now()}}});management.settle(reservation.id,true);});
   return result;
  }catch(error){if(reservation)management.settle(reservation.id,false);throw error;}
 }
 return {text,research};
}
