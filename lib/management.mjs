import {recoverVisualTasks,visualTaskRows} from './visual-task-status.mjs';
import {taskFailure} from './task-failure.mjs';
import {randomUUID} from 'node:crypto';
import {adminRole} from './admin-permissions.mjs';
import {createModelCosts} from './model-costs.mjs';
import {createPointBuckets} from './point-buckets.mjs';
import {visualDirectionFeature} from './visual-directions.mjs';
import {imageConcurrency} from './image-queue.mjs';
export const FEATURES=[
 ['image_sets','电商套图','张'],['image_clothing','服装套图','张'],['image_aplus','A+ 详情','张'],['image_replica','图像复刻','张'],['image_smart','智能创作','张'],['image_anyedit','图像修改','张'],['image_single','AI商品图','张'],['image_talent','AI 模特','张'],['image_textedit','图片文字编辑','张'],
 ['text_help','AI 帮写（商品资料 / 视觉风格）','次模型调用'],[visualDirectionFeature,'视觉方向分析','次分析'],['text_plan','AI 策划','次模型调用'],['text_polish','提示词生成与润色','次模型调用'],['text_sku','SKU 推荐与重写','次模型调用']
].map(([key,label,unit])=>({key,label,unit}));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const clean=value=>String(value??'').replace(/[\r\n\t]/g,' ').slice(0,150);
const safeUser=u=>({id:u.id,username:u.username,name:u.name,role:u.role,adminRole:adminRole(u),imageConcurrency:imageConcurrency(u),note:u.note||'',disabled:u.disabled===true,createdAt:u.createdAt,lastLoginAt:u.lastLoginAt||null});
export function createManagement(raw,context,catalog=()=>({}),{clock=()=>new Date()}={}){
 const costs=createModelCosts(raw,catalog);
 const buckets=createPointBuckets(raw,clock);let memberships=null;
 let depth=0;
 function atomic(fn){if(depth)return fn();return raw.transaction(()=>{depth++;try{return fn();}finally{depth--;}});}
 const prices=()=>{
  const values=raw.get('billingSettings','prices')?.values||{};
  return Object.fromEntries(FEATURES.map(f=>[f.key,values[f.key]??(f.key==='text_help'?values.text_analyze:undefined)??(f.key===visualDirectionFeature?null:0)]));
 };
 const rules=()=>raw.get('billingSettings','prices')?.rules||[];
 function quote(feature,details={}){
  // Pricing only consults managed models. The admin catalog still lists historical models.
  const available=catalog({includeHistory:false});
  if(feature.startsWith('image_')&&available.modelsManaged&&!available.imageModels.includes(details.model))details={...details,model:available.imageModel};
  const matches=rules().filter(r=>(r.feature===feature||(feature!==visualDirectionFeature&&r.feature==='*'))&&(r.model==='*'||r.model===details.model)&&(r.resolution==='*'||r.resolution===details.resolution));
  const score=r=>(r.feature==='*'?0:4)+(r.model==='*'?0:2)+(r.resolution==='*'?0:1);
  matches.sort((a,b)=>score(b)-score(a));
  const cost=matches[0]?.cost??prices()[feature];
  return {cost:cost??(feature===visualDirectionFeature?null:0),rule:matches[0]||null};
 }
 function billing(){
  const available=catalog(),rows=[];
  for(const {key:feature,label:featureLabel,unit} of FEATURES){
   const image=feature.startsWith('image_');
   const models=[...new Set((image?available.imageModels:available.textModels)||[])].filter(model=>typeof model==='string'&&model);
   for(const model of models)for(const resolution of image?['1K','2K','4K']:['text']){
    rows.push({feature,featureLabel,unit,model,resolution,cost:quote(feature,{model,resolution}).cost});
   }
  }
  return {rows};
 }
 function imageDetails(job,project){
  const task=job.task||{},group=job.highlights?project?.highlights:job.closeup?project?.closeup:job.retouch?project?.retouch:job.aiediting?project?.aiediting:job.anyedit?project?.anyedit:job.replicaPair?project?.replica:job.smart?project?.smart:null;
  const custom=task.sizeMode&&task.sizeMode!=='ratio'||group?.sizeMode&&group.sizeMode!=='ratio';
  const available=catalog({includeHistory:false});
  const size=String(job.size||''),mapped=Object.entries(available.sizes||{}).find(([,v])=>v===size)?.[0];
  let resolution=custom?null:task.resolution||mapped?.match(/-(2K|4K)$/)?.[1]||(mapped?'1K':null);
  if(!resolution){const edge=Math.max(...size.split('x').map(Number));resolution=edge>2048?'4K':edge>1536?'2K':'1K';}
  return {model:job.model||available.imageModel||'',resolution,size};
 }
 const wallet=id=>atomic(()=>{memberships?.sync(id);buckets.expire(id);return buckets.view(id);});
 function requireImageBalance(jobs){
  const userId=context.getStore()?.req?.actor?.id;if(!userId)return;
  const required=jobs.filter(j=>j.mode!=='demo').reduce((sum,j)=>{
   const project=raw.get('projects',j.projectId),feature=j.textEdit?'image_textedit':'image_'+(project?.kind==='setsLab'?'sets':['aiediting','retouch','highlights','closeup'].includes(project?.kind)?'anyedit':project?.kind||'sets');
   return sum+quote(feature,imageDetails(j,project)).cost;
  },0);
  const available=wallet(userId).balance;
  if(available<required)fail(402,`积分不足：本次需要 ${required} 积分，可用 ${available} 积分，还差 ${required-available} 积分。`);
 }
 // The server owns the calendar day and grant amount. The ledger is the claim record.
 const checkinDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock());
 function checkinStatus(userId){const day=checkinDay();return {day,reward:30,checkedIn:raw.list('pointLedger').some(e=>e.userId===userId&&e.source==='daily-checkin'&&e.checkinDay===day)};}
 function checkin(userId){return atomic(()=>{
  const status=checkinStatus(userId);
  if(!status.checkedIn)ledger(userId,'adjust',30,0,'每日签到奖励',{source:'daily-checkin',checkinDay:status.day});
  return {checkin:{...status,checkedIn:true},awarded:status.checkedIn?0:30,wallet:wallet(userId)};
 });}
 const featureLabel=key=>FEATURES.find(f=>f.key===key)?.label||key;
 function audit(userId,action,details={}){if(!userId)return;raw.put('activities',{id:randomUUID(),userId,action,createdAt:new Date().toISOString(),...details});}
 function ledger(userId,type,amount,cost,reason,extra={}){
  return atomic(()=>{memberships?.sync(userId);const result=buckets.apply(userId,type,amount,cost,extra);
   return raw.put('pointLedger',{...extra,id:randomUUID(),userId,type,amount:result.amount,cost,reason,balanceAfter:result.next.balance,createdAt:new Date().toISOString(),allocations:result.allocations});
  });
 }
 function reserve(userId,feature,reference,details={}){return atomic(()=>{
  const {cost,rule}=quote(feature,details);
  if(feature===visualDirectionFeature&&(!Number.isSafeInteger(cost)||cost<0))fail(428,'尚未配置视觉方向分析积分价格，请联系管理员。');
  const record={id:randomUUID(),userId,feature,cost,pricing:details,priceRule:rule,status:'reserved',reference,createdAt:new Date().toISOString()};
  if(cost)record.allocations=ledger(userId,'reserve',-cost,cost,featureLabel(feature)+' · 预扣',{reference,feature,pricing:details}).allocations;
  raw.put('pointReservations',record);return record;
 });}
 function recordFailure(id,error){const r=raw.get('pointReservations',id);if(!r||r.status==='consumed'||r.failure)return;const failure=taskFailure(error);raw.put('pointReservations',{...r,failure});}
 function settle(id,success){return atomic(()=>{
  const r=raw.get('pointReservations',id);if(!r||r.status!=='reserved')return;
  if(r.cost)ledger(r.userId,success?'consume':'refund',success?0:r.cost,r.cost,featureLabel(r.feature)+(success?' · 完成':' · 失败退回'),{reference:r.reference,feature:r.feature,pricing:r.pricing,allocations:r.allocations});
  raw.put('pointReservations',{...r,status:success?'consumed':'refunded',settledAt:new Date().toISOString()});
 });}
 function textFeature(p){return /recommend-skus|rewrite-sku/.test(p)?'text_sku':/analyze$|visual$/.test(p)?'text_help':/polish|draft/.test(p)?'text_polish':'text_plan';}
 function billText(fn){return async(...args)=>{
  const ctx=context.getStore();if(!ctx?.req.actor)return fn(...args);
  const r=reserve(ctx.req.actor.id,textFeature(ctx.req.path),ctx.req.requestId,{model:args[0]?.textModel||'',resolution:'text'});
  const projectId=ctx.req.path.match(/^\/api\/projects\/([^/]+)/)?.[1];
  raw.put('pointReservations',{...r,action:operation(ctx.req),projectId});
  ctx.textReservations??=[];ctx.textReservations.push(r.id);if(ctx.req.setsDurableText){ctx.durableTextReservations??=new Set();ctx.durableTextReservations.add(r.id);}
  try{return await costs.run({userId:r.userId,feature:r.feature,tool:args[0]?.apiTool,projectId,module:projectId?raw.get('projects',projectId)?.kind:undefined,model:r.pricing.model,resolution:'text',reference:r.id},()=>fn(...args));}catch(e){recordFailure(r.id,e);settle(r.id,false);throw e;}
 };}
 const store={...raw,transaction:atomic,put(kind,value){
  if(!['jobs','talentJobs'].includes(kind))return raw.put(kind,value);
  return atomic(()=>{
   const old=raw.get(kind,value.id),actor=context.getStore()?.req?.actor;
   let v={...value};
   if(v.status==='queued'&&old?.status!=='queued'&&old?.status!=='running'){
    const available=catalog();
    if(available.modelsManaged&&(kind==='talentJobs'||v.mode!=='demo')){
     if(!available.imageModels.length)fail(400,'图片模型已全部停用，请联系管理员。');
     if(!available.imageModels.includes(v.model))v.model=available.imageModel;
    }
    if(actor)v.userId=actor.id;
    if(v.userId&&(kind==='talentJobs'||v.mode!=='demo')){
     const project=raw.get('projects',v.projectId);
     const feature=kind==='talentJobs'?'image_talent':v.textEdit?'image_textedit':'image_'+(project?.kind==='setsLab'?'sets':['aiediting','retouch','highlights','closeup'].includes(project?.kind)?'anyedit':project?.kind||'sets');
     const reservation=reserve(v.userId,feature,kind+':'+v.id+':'+(v.attempts||1),imageDetails(v,project));
     v.billingReservationId=reservation.id;
    }
   }
   if(old?.billingReservationId&&['succeeded','failed'].includes(v.status)&&!['succeeded','failed'].includes(old.status))settle(old.billingReservationId,v.status==='succeeded');
   const saved=raw.put(kind,v);
   if(v.userId&&['succeeded','failed'].includes(v.status)&&old?.status!==v.status)audit(v.userId,v.status==='succeeded'?'图片生成完成':'图片生成失败',{status:v.status==='succeeded'?'success':'failed',resourceId:v.id,resourceName:clean(v.title||v.name),projectId:v.projectId});
   return saved;
  });
 }};
 function operation(req){
  const p=req.path;
  if(p==='/api/account/checkin')return '每日签到领取积分';
  if(p.startsWith('/api/admin/ops/costs'))return p.endsWith('/confirm')?'核对模型实际成本':'修改模型成本配置';
  if(p==='/api/auth/register')return '用户自主注册';if(p==='/api/auth/login')return '登录系统';if(p==='/api/auth/logout')return '退出登录';if(p==='/api/auth/setup')return '创建管理员';if(p==='/api/auth/users')return '创建用户';
  const accountAction=p.match(/^\/api\/auth\/users\/([^/]+)\/(status|password|profile|sessions|role|concurrency)$/);if(accountAction)return ({status:'修改账号状态',password:'重置用户密码',profile:'编辑用户资料',sessions:'强制用户退出',role:'修改管理员权限',concurrency:'修改生图并发数'})[accountAction[2]];
  if(p.includes('/admin/prices'))return '修改功能价格';if(p.includes('/points'))return '调整用户积分';
  if(p==='/api/settings')return '修改模型设置';if(p==='/api/assets')return '上传素材';if(p.startsWith('/api/assets/'))return '修改素材';
  if(req.method==='DELETE')return '删除创作任务';
  if(/export$/.test(p)||req.url.includes('download'))return '下载作品';
  const action=p.split('/').at(-1);
  const actions={plan:'生成策划方案',explore:'探索新方向',analyze:'识别商品资料',visual:'推荐视觉方向',generate:'提交图片生成',retry:'重试生成任务',restore:'恢复历史企划','recommend-skus':'推荐 SKU','rewrite-sku-task':'重写 SKU 方案','smart-plan':'智能创作策划','smart-generate':'智能创作生图','highlights-generate':'提交卖点图','highlights-fill':'提炼商品卖点','highlights-polish':'润色卖点说明','closeup-generate':'提交细节特写图','closeup-polish':'润色特写说明','closeup-fill':'识别商品细节','retouch-generate':'提交产品精修','retouch-polish':'润色精修说明','anyedit-generate':'提交图像修改','replica-generate':'提交图像复刻','edit-text':'修改图片文字','talent-jobs':'生成 AI 模特'};
  if(actions[action])return actions[action];if(/polish|draft/.test(action))return '生成或润色提示词';
  if(p==='/api/projects')return '创建商品企划';if(p.includes('project-spaces'))return '管理项目空间';
  if(req.method==='PUT')return '保存商品企划';return '更新创作内容';
 }
 function observe(req,res){
  req.path=new URL(req.url,'http://localhost').pathname;req.requestId=randomUUID();res.auditRequest=req;const started=Date.now();const ctx=context.getStore();
  res.once('finish',()=>{
   for(const id of ctx?.textReservations||[])settle(id,res.statusCode<400);
  if(!req.actor||['/api/account/activity','/api/account/plan-estimate','/api/account/generation-estimate'].includes(req.path)||req.path.startsWith('/api/admin/')&&req.method==='GET')return;
   if(!['POST','PUT','PATCH','DELETE'].includes(req.method)&&!req.path.endsWith('/export')&&!req.url.includes('download'))return;
   if(req.path.endsWith('/leave'))return;
   const projectId=req.path.match(/^\/api\/projects\/([^/]+)/)?.[1];const project=projectId&&raw.get('projects',projectId);
   audit(req.actor.id,operation(req),{status:res.statusCode<400?'success':'failed',httpStatus:res.statusCode,resourceId:projectId||req.resultSummary?.resourceId||req.path.split('/').at(-1),resourceName:clean(project?.product||project?.name||req.resultSummary?.resourceName),method:req.method,path:req.path,durationMs:Date.now()-started});
  });
  res.once('close',()=>{if(!res.writableFinished)for(const id of ctx?.textReservations||[])if(!ctx?.durableTextReservations?.has(id)){recordFailure(id,new Error('客户端连接在响应完成前断开，未能完成交付；服务商执行结果需核对。'));settle(id,false);}});
 }
 function paged(items,url){
  const q=String(url.searchParams.get('q')||'').toLowerCase(),userId=url.searchParams.get('userId'),status=url.searchParams.get('status');
  const from=url.searchParams.get('from'),to=url.searchParams.get('to');
  const filtered=items.filter(v=>(!userId||v.userId===userId)&&(!status||v.status===status)&&(!from||v.createdAt>=from)&&(!to||v.createdAt<=to+'T23:59:59.999Z')&&(!q||[v.action,v.resourceName,v.reason,v.reference,v.feature].filter(Boolean).join(' ').toLowerCase().includes(q))).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const page=Math.max(1,Math.floor(Number(url.searchParams.get('page'))||1)),size=25;return {items:filtered.slice((page-1)*size,page*size),total:filtered.length,page,pageSize:size};
 }
 function textTasks(){const visual=visualTaskRows(raw);const linked=new Set(visual.map(t=>t.reference));return raw.list('pointReservations').filter(r=>r.feature?.startsWith('text_')&&!(r.feature===visualDirectionFeature&&linked.has(r.reference))).map(r=>({
  id:r.id,kind:'text',taskType:'text',feature:r.feature,userId:r.userId,title:r.action||featureLabel(r.feature),
  status:r.status==='consumed'?'succeeded':r.status==='refunded'?'failed':'running',
  error:r.status==='refunded'?(r.failure?[r.failure.message,r.failure.code?'错误码：'+r.failure.code:'',r.failure.requestId?'请求编号：'+r.failure.requestId:''].filter(Boolean).join(' · '):'历史失败记录未保存具体原因，无法准确追溯。'):'',failure:r.failure||null,
  createdAt:r.createdAt,updatedAt:r.settledAt||r.createdAt,projectId:r.projectId,model:r.pricing?.model||'',
  points:r.cost||0,billingStatus:r.status,reservedPoints:r.status==='reserved'?r.cost:0
 })).concat(visual);}
 async function handle(req,res,body,json){
  const url=new URL(req.url,'http://localhost'),p=url.pathname,user=req.actor;
  if(!p.startsWith('/api/admin/')&&!p.startsWith('/api/account/'))return false;
  if(!user)fail(401,'请先登录。');
  if(p.startsWith('/api/admin/')&&user.role!=='admin')fail(403,'只有管理员可以访问用户管理。');
  if(req.method==='GET'&&p==='/api/account/billing'){json(res,200,billing());return true;}
  if(req.method==='GET'&&p==='/api/account/summary'){json(res,200,{wallet:wallet(user.id),checkin:checkinStatus(user.id),membership:memberships?.summary(user.id)||{status:'inactive',scheduled:[]}});return true;}
  if(req.method==='POST'&&p==='/api/account/checkin'){json(res,200,checkin(user.id));return true;}
  if(req.method==='POST'&&p==='/api/account/activity'){
   const b=await body(req),pages={highlights:'一键卖点图',closeup:'一键细节特写图',retouch:'产品精修',home:'创作概览',sets:'电商套图',clothing:'服装套图',aplus:'A+ 详情',replica:'图像复刻',smart:'智能创作',anyedit:'图像修改',single:'AI商品图',video:'视频工作台',assets:'素材资产',history:'作品与任务',settings:'模型设置',templates:'灵感模板',agent:'画板'};
   if(pages[b.page])audit(user.id,'访问'+pages[b.page],{status:'success',resourceName:pages[b.page]});json(res,200,{ok:true});return true;
  }
  if(req.method==='GET'&&p==='/api/admin/overview'){
   const users=raw.list('users').map(u=>({...safeUser(u),wallet:wallet(u.id),operationCount:raw.list('activities').filter(a=>a.userId===u.id).length}));
   json(res,200,{users,stats:{users:users.length,balance:users.reduce((s,u)=>s+u.wallet.balance,0),spent:users.reduce((s,u)=>s+u.wallet.totalSpent,0),reserved:users.reduce((s,u)=>s+u.wallet.reserved,0)},features:FEATURES,prices:prices(),rules:rules(),models:catalog().models||[],imageModels:catalog().imageModels||[],textModels:catalog().textModels||[],trackingStartedAt:raw.get('billingSettings','tracking')?.createdAt});return true;
  }
  if(req.method==='GET'&&p==='/api/admin/activities'){json(res,200,paged(raw.list('activities'),url));return true;}
  if(req.method==='GET'&&p==='/api/admin/ledger'){json(res,200,paged(raw.list('pointLedger'),url));return true;}
  if(req.method==='POST'&&p==='/api/admin/prices'){
   const b=await body(req);if(!b.prices||FEATURES.some(f=>(f.key!==visualDirectionFeature||b.prices[f.key]!=null)&&(!Number.isSafeInteger(b.prices[f.key])||b.prices[f.key]<0||b.prices[f.key]>1000000)))fail(400,'每项价格需为 0–1000000 的整数积分。');
   const nextRules=b.rules??rules();
   if(!Array.isArray(nextRules)||nextRules.length>1000)fail(400,'模型定价最多 1000 条。');
   const seen=new Set();
   for(const r of nextRules){
    if(!r||!['*',...FEATURES.map(f=>f.key)].includes(r.feature)||typeof r.model!=='string'||!r.model.trim()||r.model.length>200||!['*','1K','2K','4K','text'].includes(r.resolution)||!Number.isSafeInteger(r.cost)||r.cost<0||r.cost>1000000)fail(400,'模型规则需填写有效功能、模型编号、规格和非负整数积分。');
    if(r.resolution==='text'&&r.feature.startsWith('image_')||['1K','2K','4K'].includes(r.resolution)&&r.feature.startsWith('text_'))fail(400,'文本和图片规格不匹配。');
    const key=JSON.stringify([r.feature,r.model.trim(),r.resolution]);if(seen.has(key))fail(400,'相同功能、模型和规格不能重复定价。');seen.add(key);
   }
   raw.put('billingSettings',{id:'prices',values:Object.fromEntries(FEATURES.map(f=>[f.key,f.key===visualDirectionFeature?(Object.hasOwn(b.prices,f.key)?b.prices[f.key]:prices()[f.key]):b.prices[f.key]])),rules:nextRules.map(r=>({feature:r.feature,model:r.model.trim(),resolution:r.resolution,cost:r.cost})),updatedAt:new Date().toISOString(),operatorId:user.id});json(res,200,{prices:prices(),rules:rules()});return true;
  }
  const adjustment=p.match(/^\/api\/admin\/users\/([^/]+)\/points$/);
  if(req.method==='POST'&&adjustment){
   const target=raw.get('users',adjustment[1]);if(!target)fail(404,'用户不存在。');
   const b=await body(req);if(!Number.isSafeInteger(b.amount)||!b.amount||Math.abs(b.amount)>1000000000||!String(b.reason||'').trim()||typeof b.requestId!=='string'||!/^[a-zA-Z0-9-]{12,80}$/.test(b.requestId))fail(400,'请输入有效积分数量、调整原因和提交标识。');
   const result=atomic(()=>{
    const old=raw.list('pointLedger').find(v=>v.requestId===b.requestId);if(old){if(old.userId!==target.id||old.amount!==b.amount||old.operatorId!==user.id)fail(409,'提交标识冲突，请刷新后重试。');return old;}
    const entry=ledger(target.id,'adjust',b.amount,0,clean(b.reason),{operatorId:user.id,requestId:b.requestId});audit(target.id,'管理员调整积分',{status:'success',resourceName:clean(b.reason),operatorId:user.id,amount:b.amount});return entry;
   });json(res,200,{entry:result,wallet:wallet(target.id)});return true;
  }
  const taskMatch=p.match(/^\/api\/admin\/users\/([^/]+)\/tasks$/);
  if(req.method==='GET'&&taskMatch){url.searchParams.set('userId',taskMatch[1]);json(res,200,paged([...raw.list('jobs'),...raw.list('talentJobs')].map(j=>{const r=j.billingReservationId?raw.get('pointReservations',j.billingReservationId):null;return {id:j.id,userId:j.userId,resourceName:clean(j.title||j.name),status:j.status,createdAt:j.createdAt,projectId:j.projectId,points:r?.status==='consumed'?r.cost:0,reservedPoints:r?.status==='reserved'?r.cost:0};}).concat(textTasks().map(t=>({...t,resourceName:t.title,points:t.billingStatus==='consumed'?t.points:0}))),url));return true;}
  fail(404,'管理接口不存在。');
 }
 if(!raw.get('billingSettings','tracking'))raw.put('billingSettings',{id:'tracking',createdAt:new Date().toISOString()});
 // A text request cannot resume across a process restart; release its outstanding hold.
 for(const r of raw.list('pointReservations'))if(r.status==='reserved'&&!String(r.reference).startsWith('jobs:')&&!String(r.reference).startsWith('talentJobs:')){recordFailure(r.id,new Error('服务重启导致文本调用中断，无法取得结果。'));settle(r.id,false);}
 recoverVisualTasks(raw);
 return {store,observe,handle,billText,wallet,prices,reserve,settle,audit,quote,imageDetails,requireImageBalance,recordFailure,ledger,atomic,costs,buckets,textTasks,setMemberships(value){memberships=value;}};
}
