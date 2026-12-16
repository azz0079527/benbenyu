export function connectPlanCosts(getDraft){
  const root=document.querySelector('#app');
  let timer,retryTimer,quote;
  const selector='[data-action="plan"], [data-cloth-action="plan"]';
  const format=n=>Number(n).toLocaleString('zh-CN');
  function draw(el,result){
    el.replaceChildren();
    const row=document.createElement('div'),hint=document.createElement('span'),price=document.createElement('span');row.className='plan-cost-row';
    hint.textContent=result.quick?(result.direct?'基于出图类型，跳过 AI 策划直接生成':'载入预设方案，核对后提交'):result.direct?'基于出图类型，策划出图提示词并直接生成':'基于出图类型，策划提示词，确认后生成';price.append(getDraft()?.kind==='sets'?'策划及出图预计消耗 ':'预计消耗 ');
    const amount=document.createElement('b');amount.textContent=format(result.total);price.append(amount,' 积分');row.append(hint,price);el.append(row);
    if(result.empty||result.sample){
      const detail=document.createElement('small');
      detail.textContent=result.empty?'上传商品图片后，将按模型、规格和数量计算预计积分。':'示例演示免费，不消耗积分。';
      el.append(detail);
    }
  }
  async function update(){
    const currentProject=getDraft(),project=currentProject?.kind==='sets'?{...currentProject,mode:'live',executionMode:'confirm'}:currentProject,buttons=[...root.querySelectorAll(selector)];if(!project||!buttons.length)return;
    const key=JSON.stringify(project);
    if(quote?.key!==key){clearTimeout(retryTimer);quote={key};}
    const current=quote;
    const paint=()=>{
      for(const button of root.querySelectorAll(selector)){
        let box=button.previousElementSibling;
        if(!box?.classList.contains('plan-cost')){
          box=document.createElement('div');box.className='plan-cost';box.setAttribute('role','status');box.setAttribute('aria-live','polite');button.before(box);
        }
        if(current.result){if(box.quoteResult!==current.result){draw(box,current.result);box.quoteResult=current.result;}}
        else{
          box.quoteResult=null;
          const message=current.error||'正在计算积分…';
          if(box.textContent!==message)box.textContent=message;
        }
      }
    };
    paint();
    if(current.pending||current.result&&!current.refresh||current.error&&!current.refresh)return;
    current.pending=true;
    current.refresh=false;
    try{
      const response=await fetch('/api/account/plan-estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:key});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'估算失败');
      current.result=result;
      current.error=null;
    }catch(error){
      current.result=null;
      const disconnected=error instanceof TypeError;
      current.error='暂无法估算积分：'+(disconnected?'暂时无法连接本地服务':error.message);
      if(disconnected&&quote===current){
        clearTimeout(retryTimer);
        retryTimer=setTimeout(refreshQuotes,15000);
      }
    }finally{
      current.pending=false;
      if(quote===current)schedule();
    }
  }
  let generation,version=0,retryGeneration;
  function invalidateGeneration(){
    version++;
    clearTimeout(retryGeneration);
    schedule();
  }
  async function updateGeneration(){
    const project=getDraft(),button=root.querySelector('.generate-bar [data-action="generate"]');
    if(!project||!button){generation=null;return;}
    let box=button.previousElementSibling;
    if(!box?.classList.contains('generation-cost')){
      box=document.createElement('div');box.className='plan-cost generation-cost';
      box.setAttribute('role','status');box.setAttribute('aria-live','polite');button.before(box);
    }
    const key=JSON.stringify(project);
    // Keep one request in flight. Recheck the latest inputs after it settles.
    if(generation?.pending){
      if(generation.key!==key||generation.version!==version)generation.again=true;
      return;
    }
    if(generation?.key===key&&generation.version===version){
      if(box.textContent!==generation.value)box.textContent=generation.value;
      return;
    }
    clearTimeout(retryGeneration);
    const current=generation={key,version,pending:true};
    try{
      const response=await fetch('/api/account/generation-estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:key});
      const r=await response.json();
      if(!response.ok)throw Error(r.error||'估算失败');
      current.value=`已选 ${r.taskCount} 个任务 · ${r.imageCount} 张图片\n预计消耗 ${format(r.expected)} 积分\n实际消耗 ${format(r.actual)} 积分\n${r.scope}${r.pending?' · 尚有 '+r.pending+' 张未结算':''}`;
    }catch(error){
      current.value='暂无法计算积分：'+error.message;
      if(generation===current)retryGeneration=setTimeout(invalidateGeneration,15000);
    }finally{
      current.pending=false;
      if(generation===current){
        if(current.again||version!==current.version||!box.isConnected||JSON.stringify(getDraft())!==key)schedule();
        else if(box.textContent!==current.value)box.textContent=current.value;
      }
    }
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>{update();updateGeneration();},180);}
  new MutationObserver(records=>{
    if(records.some(r=>!r.target.closest?.('.plan-cost,[data-action="analysis-monitor"],[data-action="visual-monitor"],#analysis-monitor-content')&&[...r.addedNodes,...r.removedNodes].some(node=>!node.classList?.contains('plan-cost'))))schedule();
  }).observe(root,{childList:true,subtree:true});
  root.addEventListener('input',schedule);root.addEventListener('change',schedule);schedule();
  function refreshQuotes(){visual=null;clearTimeout(retryTimer);if(quote)quote.refresh=true;invalidateGeneration();}
  window.addEventListener('shelfie-generation-updated',invalidateGeneration);
  window.addEventListener('focus',refreshQuotes);
  window.addEventListener('online',refreshQuotes);
  window.addEventListener('shelfie-prices-updated',refreshQuotes);
}
