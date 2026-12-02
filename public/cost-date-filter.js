export function openCostDateFilter({filter,apply}){
 const d=document.createElement('dialog');d.className='admin-modal cost-date-picker';d.setAttribute('aria-label','筛选日期');
 let start=filter.from||'',end=filter.to||'',pickingEnd=false;
 const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}),initial=(start||today).split('-').map(Number);
 let month=new Date(Date.UTC(initial[0],initial[1]-1,1));
 d.innerHTML='<header><h2>筛选日期</h2><button type="button" aria-label="关闭">×</button></header><form><div class="cost-date-inputs"><label>开始日期<input type="date" name="from"></label><span>至</span><label>结束日期<input type="date" name="to"></label></div><div class="cost-calendar-nav"><button type="button" data-month="-12" aria-label="上一年">«</button><button type="button" data-month="-1" aria-label="上个月">‹</button><span>先选开始日期，再选结束日期</span><button type="button" data-month="1" aria-label="下个月">›</button><button type="button" data-month="12" aria-label="下一年">»</button></div><div class="cost-calendars"></div><p class="admin-muted">按北京时间，包含开始日和结束日；同时更新成本汇总和明细，保留用户、模型及其他筛选。</p><p data-error role="alert"></p><footer><button class="mg-button" type="button" data-clear>清除日期</button><button class="mg-button" type="button" data-cancel>取消</button><button class="mg-button mg-primary" type="submit">应用筛选</button></footer></form>';
 document.body.append(d);d.onclose=()=>d.remove();const from=d.querySelector('[name=from]'),to=d.querySelector('[name=to]'),error=d.querySelector('[data-error]');
 function render(){
  from.value=start;to.value=end;error.textContent='';
  d.querySelector('.cost-calendar-nav span').textContent=pickingEnd?'请选择结束日期':'先选开始日期，再选结束日期';
  d.querySelector('.cost-calendars').innerHTML=[0,1].map(offset=>{
   const first=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+offset,1)),shift=(first.getUTCDay()+6)%7;
   return '<section><h3>'+first.getUTCFullYear()+'年 '+(first.getUTCMonth()+1)+'月</h3><div class="cost-calendar-grid">'+['一','二','三','四','五','六','日'].map(day=>'<span>'+day+'</span>').join('')+Array.from({length:42},(_,i)=>{
    const date=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),i-shift+1)),value=date.toISOString().slice(0,10),outside=date.getUTCMonth()!==first.getUTCMonth();
    return '<button type="button" data-day="'+value+'" aria-label="'+value+'" aria-pressed="'+(value===start||value===end)+'" class="'+(outside?'outside ':'')+(value===start||value===end?'selected ':start&&end&&value>start&&value<end?'in-range ':'')+'" '+(outside?'disabled':'')+'>'+date.getUTCDate()+'</button>';
   }).join('')+'</div></section>';
  }).join('');
  d.querySelectorAll('[data-day]:not([disabled])').forEach(b=>b.onclick=()=>{const day=b.dataset.day;if(!pickingEnd){start=day;end='';pickingEnd=true;}else{if(day<start){end=start;start=day;}else end=day;pickingEnd=false;}render();});
 }
 d.querySelectorAll('[data-month]').forEach(b=>b.onclick=()=>{month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+Number(b.dataset.month),1));render();});
 from.onchange=()=>{start=from.value;pickingEnd=!!start&&!end;render();};to.onchange=()=>{end=to.value;pickingEnd=false;render();};
 d.querySelector('header button').onclick=d.querySelector('[data-cancel]').onclick=()=>d.close();
 d.querySelector('[data-clear]').onclick=()=>{start='';end='';pickingEnd=false;render();};
 d.querySelector('form').onsubmit=e=>{e.preventDefault();start=from.value;end=to.value;if(start&&end&&start>end){error.textContent='开始日期不能晚于结束日期';return;}d.close();apply({from:start,to:end});};render();d.showModal();
}
