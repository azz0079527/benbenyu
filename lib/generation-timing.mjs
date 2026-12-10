export function timingDuration(timing,start,end){
 const a=Date.parse(timing?.[start]),b=Date.parse(timing?.[end]);
 return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,b-a):null;
}
export function createGenerationTiming(queuedAt,record,clock=()=>new Date().toISOString()){
 const timing={queuedAt,startedAt:clock()};record({...timing});
 return stage=>{timing[stage]=clock();record({...timing});};
}

const measuredMs=(start,end)=>Number.isFinite(start)&&Number.isFinite(end)&&end>=start?end-start:null;
const timestamp=value=>Date.parse(value);

export function imageTaskTiming(job,now=Date.now()){
 const t=job.timing||{};
 const active=job.status==='queued'||job.status==='running';
 const start=t.queuedAt||(job.status==='queued'?job.updatedAt||job.createdAt:!(job.attempts>1)?job.createdAt:null);
 const end=active?now:timestamp(t.finishedAt||t.failedAt||job.completedAt);
 const queued=timestamp(start);
 const started=timestamp(t.startedAt||job.startedAt);
 const demo=job.mode==='demo';
 const stages=[
  ['排队等待',queued,job.status==='queued'?end:started],
  ...(demo?[['演示排版',started,timestamp(t.saveStartedAt)]]:[
   ['准备参考图和请求',started,timestamp(t.requestStartedAt)],
   ['等待接口响应头',timestamp(t.requestStartedAt),timestamp(t.headersReceivedAt)],
   ['接收响应数据',timestamp(t.headersReceivedAt),timestamp(t.bodyReceivedAt)],
   ['解析响应和解码图片',timestamp(t.bodyReceivedAt),timestamp(t.imageDecodedAt)]
  ]),
  ['保存结果',timestamp(t.saveStartedAt),timestamp(t.savedAt)]
 ];
 const totalMs=measuredMs(queued,end);
 const parts=stages.map(([label,from,to])=>({
  label,ms:Number.isFinite(queued)&&from<queued||to>end?null:measuredMs(from,to)
 }));
 const recorded=parts.reduce((sum,part)=>sum+(part.ms??0),0);
 if(totalMs!==null&&totalMs>recorded)parts.push({label:'其他或未分段耗时',ms:totalMs-recorded});
 return {totalMs,active,parts,note:demo?'耗时从本次排队开始计算。':'耗时从本次排队开始计算。等待接口响应头包含网络和服务商处理时间。'};
}

export function textTaskTiming(task,calls,now=Date.now()){
 const active=task.status==='running';
 const end=active?now:timestamp(task.settledAt);
 const requests=calls.filter(call=>call.source!=='not-sent').map(call=>({
  start:call.requestTiming?.preparationStartedAt??timestamp(call.createdAt),
  end:timestamp(call.completedAt),
  timing:call.requestTiming,
  stage:call.recognitionStage,
  failed:call.outcome==='failed'||call.outcome==='interrupted'
 })).filter(call=>Number.isFinite(call.start)).sort((a,b)=>a.start-b.start);
 const recordedStart=timestamp(task.startedAt);
 const start=task.lateCharge?(Number.isFinite(recordedStart)?recordedStart:requests[0]?.start):timestamp(task.createdAt);
 const totalMs=measuredMs(start,end);
 const spans=[];
 const parts=[];
 const add=(label,from,to)=>{
  const ms=measuredMs(from,to);
  parts.push({label,ms});
  if(ms!==null)spans.push({start:from,end:to});
 };
 requests.forEach((request,index)=>{
  const title=request.stage==='appearance'?'商品图识别':request.stage==='spec'?'参数图识别':'模型请求 '+(index+1);
  const t=request.timing;
  if(!t){
   add(title+'总耗时（无分段记录）',request.start,request.end);
   return;
  }
  const stage=(label,from,to)=>add(title+' · '+label,from,to);
  if(Number.isFinite(t.preparationStartedAt))stage('准备素材与请求',t.preparationStartedAt,t.requestStartedAt);
  const stoppedBeforeHeaders=request.failed&&!Number.isFinite(t.headersReceivedAt);
  const attempts=Array.isArray(t.transportAttempts)?t.transportAttempts:[];
  if(!attempts.length){
   stage(stoppedBeforeHeaders?'请求中止前等待':'等待接口响应头（旧记录，未细分）',t.requestStartedAt,stoppedBeforeHeaders?t.httpEndedAt:t.headersReceivedAt);
  }else{
   for(const attempt of attempts){
    const prefix=attempts.length>1?'第 '+attempt.attempt+' 次连接 · ':'';
    const end=attempt.headersReceivedAt??attempt.endedAt;
    if(!Number.isFinite(attempt.sendStartedAt)){
     stage(prefix+(attempt.failed?'连接或发送准备失败前等待':'连接与发送准备（未细分）'),attempt.startedAt,end);
     continue;
    }
    stage(prefix+(attempt.connectionReused?'连接与发送准备（复用连接）':'连接与发送准备（含连接池、DNS、握手）'),attempt.startedAt,attempt.sendStartedAt);
    if(!Number.isFinite(attempt.bodySentAt)||attempt.bodySentAt>end){
     stage(prefix+(attempt.failed?'发送中止前等待':'发送及等待响应（未细分）'),attempt.sendStartedAt,end);
     continue;
    }
    stage(prefix+'发送请求数据',attempt.sendStartedAt,attempt.bodySentAt);
    stage(prefix+(attempt.failed&&!Number.isFinite(attempt.headersReceivedAt)?'发送后等待响应（中止）':'发送后等待响应（含服务商处理）'),attempt.bodySentAt,end);
   }
  }
  if(Number.isFinite(t.headersReceivedAt)){
   const interruptedBody=request.failed&&!Number.isFinite(t.bodyReceivedAt);
   stage(interruptedBody?'接收响应中止前':'接收响应数据',t.headersReceivedAt,interruptedBody?t.httpEndedAt:t.bodyReceivedAt);
  }
  if(Number.isFinite(t.bodyReceivedAt))stage('解析接口响应',t.bodyReceivedAt,t.responseParsedAt??t.httpEndedAt);
  if(Number.isFinite(t.contentParseStartedAt))stage('解析模型返回内容',t.contentParseStartedAt,t.contentParsedAt);
 });
 if(!parts.length)parts.push({label:'模型请求',ms:null});
 for(const phase of task.taskPhases||[])add(phase.label,phase.start,phase.end);
 if(task.lateCharge&&(!task.independentVisual||task.chargeStartedAt))add('积分扣除与结算',timestamp(task.chargeStartedAt||task.createdAt),end);
 if(totalMs!==null){
  let covered=0,lastEnd=start;
  for(const span of spans.sort((a,b)=>a.start-b.start)){
   const clippedEnd=Math.min(end,span.end);
   covered+=Math.max(0,clippedEnd-Math.max(start,lastEnd,span.start));
   lastEnd=Math.max(lastEnd,clippedEnd);
  }
  if(totalMs>covered)parts.push({label:'其他或未分段耗时',ms:totalMs-covered});
 }
 const basis=task.independentVisual?'耗时从视觉方向请求开始计至当前或任务结束。':task.lateCharge
  ?(Number.isFinite(recordedStart)?'耗时从视觉方向分析开始计至积分结算。':'按最早可查的模型请求计至积分结算。')
  :'耗时从积分预扣到结算。';
 const historical=requests.some(request=>!request.timing)?'旧请求没有保存分段时间点，详情只显示当时记录的总耗时。':'';
 return {totalMs,active,parts,note:basis+'连接与发送准备包含连接池等待，以及需要新建连接时的域名解析、连接和握手；发送完成仅表示本地请求体已发出，不代表服务商已接收。发送后等待响应包含网络、网关、服务商排队和模型处理，服务商内部耗时暂无法单独测量。'+historical};
}
