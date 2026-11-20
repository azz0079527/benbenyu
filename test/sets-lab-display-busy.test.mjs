import{test}from'node:test';import assert from'node:assert/strict';import vm from'node:vm';import{readFile}from'node:fs/promises';
const source=await readFile(new URL('../public/sets-lab.js',import.meta.url),'utf8');
const {planningStatusView,planningInProgress}=await import('data:text/javascript;base64,'+Buffer.from(source.split('// End pure output settings helpers.')[0]).toString('base64'));
test('处理中关闭和展开视觉方向及策划窗口，展示交互早于busy门禁且不保存',()=>{
 const start=source.indexOf("root.addEventListener('click',e=>"),end=source.indexOf("if(busy||draft?.planningStatus==='running')return;",start),handler=source.slice(start+"root.addEventListener('click',e=>{".length,end);
 for(const key of ['visualView','view'])for(const value of ['open','close']){
  const calls=[],ctx=vm.createContext({workspaceActive:true,busy:true,e:{target:{closest:()=>({dataset:{[key]:value}})}},setVisualWindow:open=>calls.push(['visual',open]),setDrawer:open=>calls.push(['plan',open])});
  vm.runInContext(`(()=>{${handler}})()`,ctx);assert.deepEqual(calls,[[key==='visualView'?'visual':'plan',value==='open']]);
 }
 assert.ok(source.includes("if((busy||draft.planningStatus==='running')&&!e.matches('[data-visual-view],[data-view],[data-action=\"toggle-ecommerce\"]'))"));
 const functions=source.slice(source.indexOf('function setDrawer('),source.indexOf('const resetPromptKey'));
 assert.doesNotMatch(functions,/save\(|api\(|capture\(|run\(/);
});

test('刷新后服务器running禁用两处策划按钮，旧错误和本地失败不能覆盖进行中',async()=>{
 const p={id:'fixture',planningStatus:'running',cards:[]},feedback={projectId:'fixture',status:'failed',error:'上次重复提交'};
 assert.equal(planningInProgress(p,feedback),true);assert.match(planningStatusView(p,feedback),/正在生成/);assert.doesNotMatch(planningStatusView(p,feedback),/上次重复提交/);
 const buttons=[{},{}],ctx=vm.createContext({draft:p,planningFeedback:feedback,planningInProgress,root:{querySelectorAll:()=>buttons}});
 const start=source.indexOf(" root.querySelectorAll('[data-action=\"plan\"]')");vm.runInContext(source.slice(start,source.indexOf('\n}',start)),ctx);
 for(const b of buttons){assert.equal(b.disabled,true);assert.equal(b.textContent,'策划生成中…');}
 const runCode=source.slice(source.indexOf('async function run('),source.indexOf('const input='));let requests=0;
 Object.assign(ctx,{busy:false,work:()=>requests++});vm.runInContext(runCode,ctx);await vm.runInContext("run(work,{action:'plan'})",ctx);assert.equal(requests,0);
});

test('刷新后的策划状态轮询只GET，完成或失败自动更新，不重提任务；切项目丢弃旧响应',async()=>{
 const start=source.indexOf('async function pollPlanningStatus('),code=source.slice(start,source.indexOf('setInterval(pollPlanningStatus',start));
 for(const status of ['ready','failed','running']){
  const requests=[],renders=[],p={id:'fixture',planningStatus:'running',cards:[]},next={...p,planningStatus:status};
  const ctx=vm.createContext({workspaceActive:true,busy:false,planningPollPending:false,draft:p,state:{projects:[p]},planningFeedback:{projectId:p.id,status:'failed'},notice:'旧提示',noticeError:true,api:async(...args)=>{requests.push(args);return next;},render:()=>renders.push(1)});
  vm.runInContext(code,ctx);await vm.runInContext('pollPlanningStatus()',ctx);assert.deepEqual(requests,[['/api/sets-lab/projects/fixture']]);assert.equal(ctx.draft.planningStatus,status);assert.equal(renders.length,status==='running'?0:1);assert.equal(ctx.planningPollPending,false);
  if(status!=='running'){assert.equal(ctx.planningFeedback,null);await vm.runInContext('pollPlanningStatus()',ctx);assert.equal(requests.length,1);}
 }
 let release;const pending=new Promise(r=>{release=r;});const ctx=vm.createContext({workspaceActive:true,busy:false,planningPollPending:false,draft:{id:'old',planningStatus:'running'},api:()=>pending});vm.runInContext(code,ctx);const task=vm.runInContext('pollPlanningStatus()',ctx);ctx.draft={id:'new'};release({id:'old',planningStatus:'ready'});await task;assert.equal(ctx.draft.id,'new');
});

test('策划点击后立即同步右侧状态，旧错误隐藏，成功失败均展示本次结果且不写项目',async()=>{
 const runCode=source.slice(source.indexOf('async function run('),source.indexOf('const input='));
 for(const fail of [false,true]){
  const p={id:'fixture',planningStatus:'failed',planningError:'上次旧错误',cards:[]},before=JSON.stringify(p),views=[];
  let release;const pending=new Promise(resolve=>{release=resolve;});
  const ctx=vm.createContext({draft:p,busy:false,notice:'',noticeError:false,planningFeedback:null,drawerOpen:false,visualWindowOpen:true,capture(){},render(){views.push(planningStatusView(p,ctx.planningFeedback));},refresh:async()=>{},work:async()=>{await pending;if(fail)throw Error('本次连接失败');},planningStatusView});
  vm.runInContext(runCode,ctx);const task=vm.runInContext("run(work,{action:'plan'})",ctx);
  assert.match(views[0],/正在生成策划任务/);assert.doesNotMatch(views[0],/上次旧错误/);assert.equal(ctx.drawerOpen,true);assert.equal(ctx.visualWindowOpen,false);
  release();await task;assert.match(views.at(-1),fail?/本次连接失败/:/策划已生成/);assert.doesNotMatch(views.at(-1),/上次旧错误/);assert.equal(ctx.busy,false);assert.equal(JSON.stringify(p),before);
  assert.doesNotMatch(planningStatusView({id:'another',cards:[]},ctx.planningFeedback),/本次连接失败|策划已生成/);
 }
});
