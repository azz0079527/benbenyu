import fs from 'node:fs';
const file='D:/电商/APP/chatGPT/shiguang-studio/public/app.js';
let s=fs.readFileSync(file,'utf8');
const a=s.indexOf('function updateAnalysisNotice(){'),b=s.indexOf('\nfunction updateMonitor()',a);
s=s.slice(0,a)+`function projectAnalysisRunning(id){return ['analyze','visual'].some(kind=>analysisRuns.get(id+':'+kind)?.status==='running');}
function analysisReturnProject(kind){const runs=[...analysisRuns.values()].filter(r=>r.projectKind===kind&&(r.status==='running'||!r.seen)).sort((a,b)=>b.clockStart-a.clockStart);return runs.map(r=>state.projects.find(p=>p.id===r.projectId)).find(Boolean);}
function updateAnalysisNotice(){
 const entries=[...analysisRuns.entries()];
 const running=entries.find(([,r])=>r.status==='running');
 const finished=entries.find(([,r])=>r.projectId&&r.projectId!==draft?.id&&!r.seen&&r.status!=='running');
 const entry=running||finished;
 let notice=document.querySelector('#ai-analysis-notice');
 if(!entry){notice?.remove();return;}
 const [key,run]=entry,kind=key.endsWith(':visual')?'visual':'analyze';
 if(!notice){notice=document.createElement('div');notice.id='ai-analysis-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.appendChild(notice);}
 const label=(names[run.projectKind]||'')+(run.product?' · '+run.product:'');
 const message=(label?label+' · ':'')+(running?(kind==='visual'?'AI正在分析视觉方向，请稍候…':'AI正在分析核心卖点，请稍候…'):run.status==='failed'?'AI帮写未完成':'AI帮写已完成');
 const signature=key+':'+run.status+':'+message;
 if(notice.dataset.message!==signature){notice.dataset.message=signature;notice.innerHTML=(running?'<span class="ai-analysis-spinner" aria-hidden="true"></span>':'')+'<span>'+esc(message)+'</span>'+(run.projectKind&&run.projectId!==draft?.id?'<button data-action="view-analysis" data-id="'+esc(run.projectId)+'">'+(running?'查看进度':'点击查看')+'</button>':'')+(!running?'<button data-action="dismiss-analysis" data-key="'+esc(key)+'" aria-label="关闭分析提示">×</button>':'');}
}
async function runProductAnalysis(kind){
 if(!draft||projectAnalysisRunning(draft.id))return;
 if(!state.settings.textReady)throw new Error('请先在模型设置中配置并启用文本识图 API');
 if(!draft.assetIds.some(k=>asset(k)?.source==='upload'))throw new Error('请先上传真实商品图片，再使用 AI帮写');
 const original=draft,projectId=original.id;
 const run={projectId,projectKind:original.kind,product:original.product,status:'running',startedAt:new Date().toISOString(),clockStart:performance.now(),model:state.settings.textModel,phase:'正在保存资料',seen:false};
 analysisRuns.set(projectId+':'+kind,run);monitorKind=kind;
 try{
  original.textMode='live';markDirty();await save();updateBadges();
  run.phase='图片提交与模型分析中';
  const v=await api('/api/projects/'+projectId+'/'+kind,'POST',{});
  run.phase='结果回填与保存';
  if(v.source==='ai'){
   run.durationMs=v.project[kind==='visual'?'visualTiming':'analysisTiming']?.durationMs;
   // Only replace the source workspace, never the module opened while waiting.
   if(draft?.id===projectId&&!dirty){draft=v.project;dirty=false;}
   await refresh();
  }
  run.status='succeeded';run.phase='结果已保存';run.totalMs=performance.now()-run.clockStart;run.completedAt=new Date().toISOString();
  if(draft?.id===projectId){run.seen=true;render();toast('AI帮写完成，用时 '+seconds(run.totalMs)+(kind==='visual'?'，请选择视觉方向':'，五项商品资料已保存'));}
 }catch(e){run.status='failed';run.error=e.message;run.phase='请求失败';run.totalMs=performance.now()-run.clockStart;if(draft?.id===projectId){run.seen=true;toast('AI帮写未完成：'+e.message);}}
 finally{updateBadges();}
}
`+s.slice(b);
const start=s.indexOf("  else if(a==='analyze'||a==='visual-analyze')"),end=s.indexOf('\n',start);
s=s.slice(0,start)+`  else if(a==='analyze'||a==='visual-analyze')await runProductAnalysis(a==='visual-analyze'?'visual':'analyze');
  else if(a==='view-analysis'){const p=state.projects.find(p=>p.id===b.dataset.id);if(p){for(const r of analysisRuns.values())if(r.projectId===p.id&&r.status!=='running')r.seen=true;location.hash='#'+p.kind+'/'+p.id;}}
  else if(a==='dismiss-analysis'){const r=analysisRuns.get(b.dataset.key);if(r)r.seen=true;updateAnalysisNotice();}`+s.slice(end);
s=s.replace("if(draft&&['sets','clothing','aplus','single','video'].includes(route))await api", "if(draft&&!projectAnalysisRunning(draft.id)&&![...analysisRuns.values()].some(r=>r.projectId===draft.id&&!r.seen)&&['sets','clothing','aplus','single','video'].includes(route))await api");
s=s.replace(':recentGeneratedProject(route);',':analysisReturnProject(route)||recentGeneratedProject(route);');
s=s.replace('draft=structuredClone(found);dirty=false;planningPending=',"draft=structuredClone(found);for(const r of analysisRuns.values())if(r.projectId===draft.id&&r.status!=='running')r.seen=true;dirty=false;planningPending=");
s=s.replace('.forEach(b=>b.disabled=busy);updateGenerationFeedback();}', '.forEach(b=>b.disabled=busy||!!(draft&&projectAnalysisRunning(draft.id)));updateGenerationFeedback();}');
fs.writeFileSync(file,s);
