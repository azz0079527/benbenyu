import {API_MODULES,API_TOOLS,callModule} from './tool-models.mjs';
import {taskFailure} from './task-failure.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {requirePermission} from './admin-permissions.mjs';
const scope=new AsyncLocalStorage(),now=()=>new Date().toISOString();
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e12;
export async function observeModelRequest(fn,trace,recognitionStage,requestTiming,parse){
 const ctx=scope.getStore();
 const record=ctx?.start(recognitionStage);
 let response;
 try{response=await fn();}
 catch(error){ctx?.finish(record,null,error,trace,requestTiming);throw error;}
 // Supplier usage is valid even if its returned content cannot be parsed.
 try{return parse?parse(response):response;}
 finally{ctx?.finish(record,response,null,trace,requestTiming);}
}
export function createModelCosts(raw,catalog=()=>({})){
 const settings=()=>({id:'rates',revision:0,rules:[],cnyPerCredit:null,...raw.get('costSettings','rates')});
 const tracking=raw.get('costSettings','tracking')||raw.put('costSettings',{id:'tracking',createdAt:now()});
 // No in-flight request can survive a process restart. Its supplier charge remains unconfirmed.
 for(const r of raw.list('modelCosts'))if(r.source==='pending')raw.put('modelCosts',{...r,source:'unknown',outcome:'interrupted',completedAt:now()});
 function run(details,fn){
  const current=catalog(),task=details.taskId?(raw.get('jobs',details.taskId)||raw.get('talentJobs',details.taskId)):null,projectId=details.projectId||task?.projectId||current.projectId||null;
  const project=projectId?raw.get('projects',projectId):null;
  details={...details,tool:details.tool||(details.resolution==='text'?current.tool:'image_generation')||null,module:details.module||(String(details.reference||'').startsWith('admin-model-test:')?'model_test':project?.kind||current.module||null),projectId,path:details.path||current.path||null};
  let started=false;
  return scope.run({start(recognitionStage){started=true;const config=settings(),matches=config.rules.filter(r=>r.model===details.model&&(details.resolution==='text'?r.resolution==='text':r.resolution===details.resolution||r.resolution==='*'));matches.sort((a,b)=>Number(b.resolution!=='*')-Number(a.resolution!=='*'));return raw.put('modelCosts',{id:randomUUID(),...details,...(recognitionStage?{recognitionStage}:{}),createdAt:now(),source:'pending',amountMicros:null,currency:matches[0]?.currency||'credit',pricingSnapshot:matches[0]?structuredClone(matches[0]):null,priceRevision:config.revision});},finish(record,response,error,trace,requestTiming){
   const usage=response?.usage,read=(...values)=>values.find(v=>Number.isSafeInteger(v)&&v>=0);
   const input=read(usage?.prompt_tokens,usage?.input_tokens),output=read(usage?.completion_tokens,usage?.output_tokens),cached=read(usage?.prompt_tokens_details?.cached_tokens,usage?.input_tokens_details?.cached_tokens)??0;
   const reasoning=trace?read(usage?.completion_tokens_details?.reasoning_tokens):undefined;
   const diagnostics=trace?{requestTrace:{...trace,finishReason:response?.choices?.[0]?.finish_reason??null}}:{};
   const rate=record.pricingSnapshot;let amountMicros=null;
   if(!error&&rate){
    if(record.resolution!=='text'&&Array.isArray(response?.data)&&response.data.length===1)amountMicros=rate.unitMicros;
    if(record.resolution==='text'&&input!==undefined&&output!==undefined&&cached<=input){
     // Cached input uses its own rate when supplied, otherwise the standard input rate.
     const tier=rate.longContext&&input>rate.longContext.threshold?rate.longContext:rate;
     const numerator=BigInt(input-cached)*BigInt(tier.inputMicros)+BigInt(cached)*BigInt(tier.cachedInputMicros??tier.inputMicros)+BigInt(output)*BigInt(tier.outputMicros);
     const rounded=(numerator+999999n)/1000000n;if(rounded<=BigInt(Number.MAX_SAFE_INTEGER))amountMicros=Number(rounded);
    }
   }
   raw.put('modelCosts',{...record,completedAt:now(),source:amountMicros===null?'unknown':'estimated',amountMicros,outcome:error?'failed':'returned',...(error?{failure:taskFailure(error)}:{}),...diagnostics,...(requestTiming?{requestTiming}:{}),usage:input!==undefined&&output!==undefined?{inputTokens:input,outputTokens:output,cachedTokens:cached,...(reasoning===undefined?{}:{reasoningTokens:reasoning})}:null,providerRequestId:typeof response?.id==='string'?response.id.slice(0,200):null,uncertainty:error?'服务请求失败或中断，服务商是否计费待核对':!rate?'未配置调用时成本单价':amountMicros===null?'服务商未返回完整用量，待核对实际账单':''});
  }},async()=>{try{return await fn();}finally{if(!started)raw.put('modelCosts',{id:randomUUID(),...details,createdAt:now(),completedAt:now(),source:'not-sent',amountMicros:0,outcome:'not-sent',uncertainty:'本地校验结束，未向服务商发出请求'});}});
 }
 function dates(url){const from=url.searchParams.get('from')||'',to=url.searchParams.get('to')||'';for(const v of [from,to])if(v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))fail(400,'请选择有效日期。');if(from&&to&&from>to)fail(400,'开始日期不能晚于结束日期。');return {start:from?Date.parse(from+'T00:00:00+08:00'):-Infinity,end:to?Date.parse(to+'T23:59:59.999+08:00'):Infinity};}
 function legacyRecords(all){
  const resetAt=raw.get('costSettings','tracking')?.resetAt;
  const deletedPeriods=raw.get('costSettings','tracking')?.deletedCostPeriods||[];
  const afterReset=r=>(!resetAt||Date.parse(r.createdAt)>=Date.parse(resetAt))&&!deletedPeriods.some(p=>{const time=Date.parse(r.settledAt||r.completedAt||r.updatedAt||r.createdAt);return time>=Date.parse(p.from)&&time<Date.parse(p.to);});
  const references=new Set(all.map(v=>v.reference));
  const historical=[];const coveredTasks=new Set(all.map(v=>v.taskId).filter(Boolean));
  for(const r of raw.list('pointReservations'))if(afterReset(r)&&!references.has(r.id)&&!(r.feature==='text_visual_direction'&&references.has(r.reference))&&r.status!=='reserved'){
   const task=r.reference?.match(/^(jobs|talentJobs):([^:]+):/);if(task)coveredTasks.add(task[2]);
   historical.push({id:'legacy-reservation:'+r.id,reference:r.id,taskId:task?.[2],userId:r.userId,model:r.pricing?.model||'未记录模型',resolution:r.pricing?.resolution||'text',createdAt:r.createdAt,completedAt:r.settledAt||r.createdAt,amountMicros:null,source:'historical',outcome:r.status,uncertainty:'历史计费记录未追踪服务商用量，不能推算实际成本'});
  }
  for(const kind of ['jobs','talentJobs'])for(const j of raw.list(kind))if(afterReset(j)&&j.mode!=='demo'&&!coveredTasks.has(j.id)&&['failed','succeeded'].includes(j.status))historical.push({id:'legacy-task:'+kind+':'+j.id,taskId:j.id,userId:j.userId,model:j.model||'未记录模型',resolution:'未知',createdAt:j.createdAt,completedAt:j.completedAt||j.updatedAt||j.createdAt,amountMicros:null,source:'historical',outcome:j.status,uncertainty:'历史任务未追踪调用成本'});
  return historical;
 }
 function describeCall(record,sharedCounts){
  const task=record.taskId&&record.resolution!=='text'?(raw.get('jobs',record.taskId)||raw.get('talentJobs',record.taskId)):null;
  const reservation=(record.reference?raw.get('pointReservations',record.reference):null)||(task?.billingReservationId?raw.get('pointReservations',task.billingReservationId):null);
  const isTest=record.module==='model_test'||String(record.reference||'').startsWith('admin-model-test:');
  const known=reservation&&Number.isSafeInteger(reservation.cost)&&reservation.cost>=0&&['reserved','consumed','refunded'].includes(reservation.status);
  const userCost=known?{points:reservation.cost,status:reservation.status,sharedCalls:sharedCounts.get(reservation.id)||1}:isTest?{points:0,status:'not-charged',sharedCalls:1}:{points:null,status:'unknown',sharedCalls:1};
  const feature=record.feature||reservation?.feature;
  const module=callModule(raw,{...record,reference:record.reference||'',feature});
  const tool=record.tool||({text_help:'help',text_visual_direction:'visual',text_plan:'plan',text_polish:'polish',text_sku:'sku'})[feature]||(String(record.reference||'').startsWith('admin-model-test:')?'model_test':feature?.startsWith('image_')||record.resolution&&record.resolution!=='text'&&record.resolution!=='未知'?'image_generation':null);
  const functionLabel=feature==='image_textedit'?'图片文字编辑':API_TOOLS.find(t=>t.id===tool)?.label||({image_generation:'图片生成',model_test:'模型测试'})[tool]||'未记录';
  return {...record,userCost,module,moduleLabel:API_MODULES.find(m=>m.id===module&&m.id!=='unknown')?.label||'未记录',tool,functionLabel};
 }
 function report(url){
  const {start,end}=dates(url),userId=url.searchParams.get('userId')||'',model=url.searchParams.get('model')||'';
  const userMatches=r=>!userId||r.userId===userId,within=timestamp=>{const n=Date.parse(timestamp);return n>=start&&n<=end;};
  const all=raw.list('modelCosts').map(r=>({...r,currency:r.currency||r.pricingSnapshot?.currency||'credit'})),historical=legacyRecords(all);
  const sharedCounts=new Map();for(const r of all)if(r.reference)sharedCounts.set(r.reference,(sharedCounts.get(r.reference)||0)+1);
  const entries=[...all,...historical].filter(r=>userMatches(r)&&(!model||r.model===model)&&within(r.completedAt||r.createdAt)).sort((a,b)=>String(b.completedAt||b.createdAt).localeCompare(a.completedAt||a.createdAt));
  const day=s=>new Date(s).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
  const rowsModel=new Map(),rowsUser=new Map(),rowsDay=new Map();
  const row=(map,key)=>{if(!map.has(key))map.set(key,{key,costMicros:0,directCnyMicros:0,estimatedMicros:0,confirmedMicros:0,unknown:0,historical:0,pending:0,calls:0,receivedMicros:0,refundMicros:0});return map.get(key);};
  const summary=row(new Map(),'total');
  const add=(target,r)=>{target.calls++;if(r.amountMicros!==null){if(r.currency==='CNY')target.directCnyMicros+=r.amountMicros;else {target.costMicros+=r.amountMicros;target[r.source==='confirmed'?'confirmedMicros':'estimatedMicros']+=r.amountMicros;}}else target.unknown++;if(r.source==='historical')target.historical++;if(r.source==='pending')target.pending++;};
  for(const r of entries)for(const target of [summary,row(rowsModel,r.model),row(rowsUser,r.userId||'未知用户'),row(rowsDay,day(r.completedAt||r.createdAt))])add(target,r);
  // Recharge is prepaid cash. Never allocate it to models or pretend it is earned service revenue.
  for(const o of raw.list('orders').filter(userMatches)){
   if(['paid','refunded'].includes(o.status)&&o.paidAt&&within(o.paidAt))for(const target of [summary,row(rowsUser,o.userId),row(rowsDay,day(o.paidAt))])target.receivedMicros+=o.amountCents*10000;
   if(o.status==='refunded'&&o.refundedAt&&within(o.refundedAt))for(const target of [summary,row(rowsUser,o.userId),row(rowsDay,day(o.refundedAt))])target.refundMicros+=o.amountCents*10000;
  }
  const conversion=settings().cnyPerCredit;
  const finalize=r=>{const total=conversion===null&&r.costMicros?null:r.directCnyMicros+Math.round(r.costMicros*(conversion||0));return {...r,netReceivedMicros:r.receivedMicros-r.refundMicros,costCnyMicros:total,cashSurplusMicros:r.unknown||model||total===null?null:r.receivedMicros-r.refundMicros-total};};
  const source=url.searchParams.get('source')||'',q=(url.searchParams.get('q')||'').toLowerCase(),filtered=entries.filter(r=>(!source||r.source===source)&&(!q||[r.id,r.reference,r.model,r.providerRequestId,r.manual?.reference].join(' ').toLowerCase().includes(q)));
  const pageSize=url.searchParams.get('pageSize')==='20'?20:10;
  const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const requestedPage=Number(url.searchParams.get('page'));
  const page=Math.min(totalPages,Math.max(1,Number.isFinite(requestedPage)?Math.floor(requestedPage)||1:1));
  return {summary:finalize(summary),byModel:[...rowsModel.values()].map(finalize),byUser:[...rowsUser.values()].map(finalize),byDay:[...rowsDay.values()].sort((a,b)=>b.key.localeCompare(a.key)).map(finalize),items:filtered.slice((page-1)*pageSize,page*pageSize).map(r=>describeCall(r,sharedCounts)),total:filtered.length,page,pageSize,totalPages,trackingStartedAt:tracking.createdAt,modelFiltered:!!model,cnyPerCredit:conversion};
 }
 async function handle(req,res,body,json){const url=new URL(req.url,'http://localhost'),p=url.pathname;if(!p.startsWith('/api/admin/ops/costs'))return false;requirePermission(req.actor,'costs');
  if(req.method==='GET'&&p==='/api/admin/ops/costs/config'){json(res,200,{...settings(),imageModels:catalog().imageModels||[],textModels:catalog().textModels||[],trackingStartedAt:tracking.createdAt});return true;}
  if(req.method==='POST'&&p==='/api/admin/ops/costs/config'){
   requirePermission(req.actor,'costSettings');const b=await body(req);if(!Array.isArray(b.rules)||b.rules.length>300)fail(400,'最多保存 300 条成本单价。');if(b.cnyPerCredit!==null&&(typeof b.cnyPerCredit!=='number'||!Number.isFinite(b.cnyPerCredit)||b.cnyPerCredit<=0||b.cnyPerCredit>10000))fail(400,'请填写有效的人民币购入成本，或留空。');const seen=new Set();
   for(const r of b.rules){if(r?.currency&&!['CNY','credit'].includes(r.currency))fail(400,'请选择有效成本币种。');if(!r||typeof r.model!=='string'||!r.model.trim()||r.model.trim().length>200||!['1K','2K','4K','*','text'].includes(r.resolution))fail(400,'请填写有效模型和规格。');const key=JSON.stringify([r.model.trim(),r.resolution]);if(seen.has(key))fail(400,'相同模型和规格不能重复。');seen.add(key);if(r.resolution==='text'?!integer(r.inputMicros)||!integer(r.outputMicros)||r.cachedInputMicros!==null&&r.cachedInputMicros!==undefined&&!integer(r.cachedInputMicros):!integer(r.unitMicros))fail(400,'成本单价需为非负金额，最多六位小数，每项不超过 100 万元。');}
   for(const r of b.rules)if(r.longContext&&(!Number.isSafeInteger(r.longContext.threshold)||r.longContext.threshold<1||r.longContext.threshold>100000000||!integer(r.longContext.inputMicros)||!integer(r.longContext.outputMicros)||!integer(r.longContext.cachedInputMicros)))fail(400,'请检查长上下文阈值和价格。');
   raw.transaction(()=>{const old=settings();if(b.revision!==old.revision)fail(409,'成本单价已在其他页面更新，请刷新后重试。');raw.put('costSettings',{id:'rates',revision:old.revision+1,cnyPerCredit:b.cnyPerCredit,rules:b.rules.map(r=>({model:r.model.trim(),resolution:r.resolution,currency:r.currency||'credit',...(r.resolution==='text'?{inputMicros:r.inputMicros,outputMicros:r.outputMicros,cachedInputMicros:r.cachedInputMicros??null,...(r.longContext?{longContext:r.longContext}:{})}:{unitMicros:r.unitMicros})})),updatedAt:now(),operatorId:req.actor.id});});json(res,200,settings());return true;
  }
  if(req.method==='GET'&&p==='/api/admin/ops/costs'){json(res,200,report(url));return true;}
  const match=p.match(/^\/api\/admin\/ops\/costs\/([^/]+)\/confirm$/);
  if(req.method==='POST'&&match){requirePermission(req.actor,'costSettings');const b=await body(req);if(!integer(b.amountMicros)||typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>300||typeof b.reference!=='string'||!b.reference.trim()||b.reference.length>150)fail(400,'请输入实际成本、账单/请求凭证号和核对说明。');raw.transaction(()=>{const costId=decodeURIComponent(match[1]),old=raw.get('modelCosts',costId)||legacyRecords(raw.list('modelCosts')).find(v=>v.id===costId);if(!old)fail(404,'调用记录不存在。');if(old.source==='pending')fail(409,'调用尚未结束，请等待后核对。');if(b.revision!==(old.manualRevision||0))fail(409,'此成本已被核对，请刷新后重试。');const manual={amountMicros:b.amountMicros,reason:b.reason.trim(),reference:b.reference.trim(),operatorId:req.actor.id,confirmedAt:now()};raw.put('costAdjustments',{id:randomUUID(),costId:old.id,previousAmountMicros:old.amountMicros,...manual});raw.put('modelCosts',{...old,source:'confirmed',amountMicros:b.amountMicros,manual,manualRevision:(old.manualRevision||0)+1});});json(res,200,{ok:true});return true;}
  fail(404,'成本统计接口不存在。');
 }
 return {run,report,settings,handle};
}
