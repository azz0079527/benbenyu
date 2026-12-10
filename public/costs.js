function openCostDateFilter({filter,apply}){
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

let costDetailsPageSize=10;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number(n||0).toLocaleString('zh-CN');
const credit=n=>n===null?'待核对':'$'+(n/1e6).toFixed(6);
const amount=r=>r.currency==='CNY'?'¥'+(r.amountMicros/1e6).toFixed(6):credit(r.amountMicros);
const yuan=n=>n===null?'待补齐':'¥'+(n/1e6).toFixed(4);
const time=s=>s?new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—';
const sourceName={estimated:'按用量估算',confirmed:'账单已核对',unknown:'待核对',historical:'历史未追踪',pending:'进行中','not-sent':'本地未发出'};

export function recognitionBadge(stage) {
 if(stage==='appearance')return '<span class="admin-recognition-stage appearance">商品图分析</span>';
 if(stage==='spec')return '<span class="admin-recognition-stage spec">参数图识别</span>';
 return '';
}

// Price snapshots explain this call even after the configured rates change.
export function costBreakdown(r){
 const price=r.pricingSnapshot,u=r.usage;
 if(!price)return '';
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const symbol=r.currency==='CNY'?'¥':'$';
 const decimal=(numerator,scale)=>{const base=10n**BigInt(scale),whole=numerator/base;let fraction=(numerator%base).toString().padStart(scale,'0').replace(/0+$/,'');return whole.toString()+(fraction?'.'+fraction:'');};
 const money=(n,scale)=>symbol+decimal(n,scale);
 const component=(label,count,unit)=>({label,count,unit,numerator:BigInt(count)*BigInt(unit)});
 let parts=[],note='';
 if(r.resolution==='text'){
  if(!u||![u.inputTokens,u.outputTokens,u.cachedTokens??0].every(valid)||(u.cachedTokens??0)>u.inputTokens)return '';
  const tier=price.longContext&&u.inputTokens>price.longContext.threshold?price.longContext:price;
  if(!valid(tier.inputMicros)||!valid(tier.outputMicros)||!valid(tier.cachedInputMicros??tier.inputMicros))return '';
  const cached=u.cachedTokens??0,uncached=u.inputTokens-cached;
  if(uncached)parts.push(component('未命中缓存的输入',uncached,tier.inputMicros));
  if(cached)parts.push(component('缓存读取',cached,tier.cachedInputMicros??tier.inputMicros));
  parts.push(component('输出（含思考）',u.outputTokens,tier.outputMicros));
  if(cached&&tier.cachedInputMicros==null)note+='本次未配置缓存单价，缓存按普通输入单价估算。';
  if(tier!==price)note+='本次使用长上下文单价。';
 }else{
  if(!valid(price.unitMicros))return '';
  parts=[component('图片生成',1,price.unitMicros*1000000)];
 }
 const total=parts.reduce((sum,p)=>sum+p.numerator,0n),rounded=(total+999999n)/1000000n;
 const rows=parts.map(p=>'<tr><td>'+p.label+'</td><td>'+number(p.count)+(r.resolution==='text'?' token':' 张')+'</td><td>'+money(BigInt(p.unit),r.resolution==='text'?9:12)+(r.resolution==='text'?' / 千 token':' / 张')+'</td><td>'+money(p.numerator,12)+'</td></tr>').join('');
 const formula=parts.map(p=>number(p.count)+(r.resolution==='text'?' ÷ 1,000 × '+money(BigInt(p.unit),9):' × '+money(BigInt(p.unit),12))).join(' ＋ ')+' ＝ '+money(total,12);
 const sums=parts.map(p=>money(p.numerator,12)).join(' ＋ ')+' ＝ '+money(total,12);
 if(r.source==='confirmed')note+='此处为调用时单价估算；本条显示金额以已核对账单为准。';
 return '<details class="admin-cost-breakdown"><summary>费用组成与公式</summary><div class="admin-cost-breakdown-body"><table><thead><tr><th>组成</th><th>用量</th><th>单价</th><th>费用</th></tr></thead><tbody>'+rows+'</tbody></table><p><strong>计算公式</strong><br>'+formula+'</p><p><strong>费用相加</strong><br>'+sums+'</p><p>估算合计：'+money(rounded,6)+'。按系统规则向上取整至小数点后六位；使用本次调用的价格快照，不含账单抹零、优惠或代金券。</p>'+(note?'<p>'+note+'</p>':'')+'</div></details>';
}

export function usageMarkup(r){
 if(r.resolution==='text')return r.usage?'输入 '+number(r.usage.inputTokens)+'<br>输出 '+number(r.usage.outputTokens)+'<br>缓存读取 '+number(r.usage.cachedTokens):'未返回完整用量';
 if(!['1K','2K','4K','*'].includes(r.resolution))return '未记录图片用量';
 const quantity=r.source==='not-sent'?'0 张（未发出）':['estimated','confirmed'].includes(r.source)||r.outcome==='returned'?'1 张':'按张计费';
 const rate=r.pricingSnapshot?.unitMicros;
 const price=Number.isSafeInteger(rate)&&rate>=0?'<small>调用时单价 '+(r.currency==='CNY'?'¥':'$')+(rate/1e6).toFixed(6)+' / 张</small>':'<small>调用时单价未记录</small>';
 return quantity+price;
}

function userCostMarkup(cost){
 if(!cost||cost.points===null)return '未记录<small>无法确认积分结算</small>';
 const status={reserved:'已预扣',consumed:'已消费',refunded:'已退款','not-charged':'不扣积分'}[cost.status]||'未记录';
 return number(cost.points)+' 积分<small>'+status+'</small>'+(cost.sharedCalls>1?'<small>同笔结算 · 共 '+number(cost.sharedCalls)+' 条调用<br>积分勿重复相加</small>':'');
}


export function numberedPagination(report,prefix){
 const {page,pageSize,total}=report;
 const totalPages=report.totalPages??Math.max(1,Math.ceil(total/pageSize));
 const nearby=Array.from({length:5},(_,index)=>page+index-2).filter(n=>n>=1&&n<=totalPages);
 const pages=[...new Set([1,...nearby,totalPages])];
 const pageButtons=pages.map((n,index)=>{
  const gap=index>0&&n-pages[index-1]>1?'<span aria-hidden="true">…</span>':'';
  const current=n===page?'aria-current="page" disabled':'';
  return `${gap}<button type="button" data-${prefix}-page="${n}" ${current} aria-label="第 ${n} 页">${n}</button>`;
 }).join('');
 return `<div class="admin-pagination">
  <span>共 ${number(total)} 条 · 第 ${page} / ${totalPages} 页</span>
  <div class="cost-pagination-actions">
   <label class="cost-page-size">每页 <select data-${prefix}-page-size aria-label="每页记录数">
    <option value="10" ${pageSize===10?'selected':''}>10 条</option>
    <option value="20" ${pageSize===20?'selected':''}>20 条</option>
    ${prefix==='task'?'<option value="50" '+(pageSize===50?'selected':'')+'>50 条</option>':''}
   </select></label>
   <button type="button" data-${prefix}-page="${page-1}" ${page<=1?'disabled':''}>上一页</button>
   ${pageButtons}
   <button type="button" data-${prefix}-page="${page+1}" ${page>=totalPages?'disabled':''}>下一页</button>
  </div>
 </div>`;
}

export async function renderCosts(c,ctx){
 const {api,table,controls,pagination,modal,filter,page,users,valid,notice}=ctx;
 let [report,config]=await Promise.all([api('/api/admin/ops/costs?'+new URLSearchParams({...filter,page,pageSize:costDetailsPageSize})),api('/api/admin/ops/costs/config')]);if(!valid())return;
 const modelOptions='<option value="">全部模型</option>'+[...new Set([...config.imageModels,...config.textModels,...config.rules.map(v=>v.model),...report.byModel.map(v=>v.key),...(filter.model?[filter.model]:[])])].map(v=>`<option value="${esc(v)}" ${filter.model===v?'selected':''}>${esc(v)}</option>`).join('');
 const user=id=>{const u=users.find(v=>v.id===id);return u?esc(u.name):'未知用户';},s=report.summary;
 c.innerHTML=`<div class="mg-stats">${[['净充值收入',yuan(s.netReceivedMicros)],['已知模型成本',yuan(s.costCnyMicros)],['参考结余（充值口径）',yuan(s.cashSurplusMicros)],['待核对 / 历史记录',number(s.unknown)+' / '+number(s.historical)]].map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div><section class="admin-card"><h2>统计口径</h2><p class="admin-muted">充值收入按实际到账时间统计，退款按实际退款时间冲减；模型成本按调用结束时间统计，均使用北京时间。参考结余＝净充值收入－模型成本，包含预充值的时间差，不代表会计利润；尚未计入人工、服务器、支付手续费等费用。${report.modelFiltered?'当前已筛选模型：收入仍为所选用户同期全部充值，不向模型分摊，因此不计算结余。':''}</p><p class="admin-muted">人民币直付成本 ${yuan(s.directCnyMicros||0)}；服务商额度成本 ${credit(s.costMicros)}，其中估算 ${credit(s.estimatedMicros)}、账单已核对 ${credit(s.confirmedMicros)}。人民币按当前购入成本 ${report.cnyPerCredit===null?'待设置':'1 美元额度＝'+esc(report.cnyPerCredit)+' 元'} 折算，可调整用于成本估值。存在未知成本时不显示完整结余。</p><p class="admin-muted">调用追踪始于 ${time(report.trackingStartedAt)}。历史未追踪记录不补算为零。仅统计本系统调用，不导入服务商账号中其他软件的消费。搜索与来源筛选仅影响下方调用明细；日期、用户、模型筛选作用于成本汇总。</p><button class="mg-button" data-cost-config>配置成本单价</button></section><section class="admin-card"><h2>按模型统计</h2>${table(['模型','记录数','成本（按币种）','折算人民币','待核对'],report.byModel.map(r=>`<tr><td>${esc(r.key)}</td><td>${number(r.calls)}</td><td>${credit(r.costMicros)}${r.directCnyMicros?'<br>¥'+(r.directCnyMicros/1e6).toFixed(6):''}</td><td>${yuan(r.costCnyMicros)}</td><td>${number(r.unknown)}</td></tr>`).join(''))}</section><details class="admin-card"><summary>按用户统计</summary>${table(['用户','净充值收入','已知成本','参考结余','待核对'],report.byUser.map(r=>`<tr><td>${user(r.key)}</td><td>${yuan(r.netReceivedMicros)}</td><td>${yuan(r.costCnyMicros)}</td><td>${yuan(r.cashSurplusMicros)}</td><td>${number(r.unknown)}</td></tr>`).join(''))}</details><details class="admin-card"><summary>按日期统计</summary>${table(['日期','净充值收入','已知成本','参考结余','待核对'],report.byDay.map(r=>`<tr><td>${esc(r.key)}</td><td>${yuan(r.netReceivedMicros)}</td><td>${yuan(r.costCnyMicros)}</td><td>${yuan(r.cashSurplusMicros)}</td><td>${number(r.unknown)}</td></tr>`).join(''))}</details>${detailsMarkup(report)}`;
 function detailsMarkup(report){return `<section class="admin-card" data-cost-details><div class="admin-cost-heading"><h2>调用成本明细</h2><div class="admin-actions"><span class="admin-muted" data-cost-refresh-status role="status" aria-live="polite"></span><button class="mg-button" type="button" data-cost-refresh>刷新</button><button class="mg-button" type="button" data-cost-filter-date>${filter.from||filter.to?esc((filter.from||'不限')+' 至 '+(filter.to||'不限')):'筛选日期'} ▾</button><button class="mg-button" type="button" data-cost-filter-user>筛选用户${filter.userId?'（已筛选）':''} ▾</button><button class="mg-button" type="button" data-cost-filter-model>筛选模型${filter.model?'（已筛选）':''} ▾</button></div></div>${table(['时间 / 用户','模块 / 功能','模型 / 规格','用量','成本（额度）','用户成本','依据 / 处理'],report.items.map(r=>`<tr><td>${time(r.completedAt||r.createdAt)}<small>${user(r.userId)}</small></td><td>${esc(r.moduleLabel||'未记录')}<small>${esc(r.functionLabel||'未记录')}</small>${recognitionBadge(r.recognitionStage)}</td><td>${esc(r.model)}<small>${esc(r.resolution)}</small><details class="admin-cost-record-id"><summary>查看编号</summary><label>调用记录编号<input type="text" readonly aria-label="调用记录编号" value="${esc(r.id)}"></label><button class="mg-button" type="button" data-cost-copy-id="${esc(r.id)}">复制编号</button><span data-copy-status role="status" aria-live="polite"></span></details></td><td>${usageMarkup(r)}</td><td>${r.amountMicros===null?'待核对':amount(r)}<small>${sourceName[r.source]||esc(r.source)}</small>${costBreakdown(r)}</td><td>${userCostMarkup(r.userCost)}</td><td>${esc(r.manual?.reason||r.uncertainty||'调用时价格快照')}<small>${esc(r.manual?.reference||r.providerRequestId||'')}</small>${!['not-sent','pending'].includes(r.source)?`<button class="mg-button" data-cost-confirm="${esc(r.id)}">核对账单</button>`:''}</td></tr>`).join(''))}<div data-cost-pagination></div></section>`;}
 controls(c,[],`<label>模型<select name="model">${modelOptions}</select></label><label>明细来源<select name="source"><option value="">全部来源</option>${Object.entries(sourceName).map(([key,label])=>`<option value="${key}" ${filter.source===key?'selected':''}>${label}</option>`).join('')}</select></label>`);

 c.querySelector('input[name="q"]').placeholder='调用编号、模型或凭证号';
 function filterDialog(field,label,options,description){
  const d=document.createElement('dialog');d.className='admin-modal';d.setAttribute('aria-label','筛选'+label);d.innerHTML=`<header><h2>筛选${label}</h2><button type="button" aria-label="关闭">×</button></header><form><label>${label}<select name="${field}">${options}</select></label><p class="admin-muted">${description}</p><footer><button class="mg-button" type="button" data-cancel>取消</button><button class="mg-button mg-primary" type="submit">应用筛选</button></footer></form>`;document.body.append(d);d.onclose=()=>d.remove();d.querySelector('header button').onclick=d.querySelector('[data-cancel]').onclick=()=>d.close();d.querySelector('form').onsubmit=e=>{e.preventDefault();const form=c.querySelector('[data-filters]');form.elements[field].value=d.querySelector('select').value;d.close();form.requestSubmit();};d.showModal();
 }
 function bindDetails(){
 const details=c.querySelector('[data-cost-details]');
 details.querySelectorAll('[data-cost-copy-id]').forEach(button=>button.onclick=async()=>{
  const container=button.closest('details'),status=container.querySelector('[data-copy-status]');
  button.disabled=true;
  try{await navigator.clipboard.writeText(button.dataset.costCopyId);status.textContent='已复制';}
  catch{const input=container.querySelector('input');input.focus();input.select();status.textContent='请手动复制已选中的编号';}
  finally{button.disabled=false;}
 });

 const totalPages=report.totalPages||Math.max(1,Math.ceil(report.total/report.pageSize));
 details.querySelector('[data-cost-pagination]').innerHTML=numberedPagination(report,'cost');
 details.querySelectorAll('[data-cost-page]').forEach(button=>button.onclick=()=>loadDetails(Number(button.dataset.costPage),report.pageSize));
 details.querySelector('[data-cost-page-size]').onchange=e=>loadDetails(1,Number(e.target.value));
 details.querySelector('[data-cost-refresh]').onclick=()=>loadDetails(report.page,report.pageSize);
 async function loadDetails(nextPage,nextPageSize){
  const button=details.querySelector('[data-cost-refresh]'),status=details.querySelector('[data-cost-refresh-status]');
  button.disabled=true;button.textContent='刷新中…';status.textContent='正在获取最新明细…';details.setAttribute('aria-busy','true');
  details.querySelectorAll('[data-cost-page], [data-cost-page-size]').forEach(control=>control.disabled=true);
  try{
   const next=await api('/api/admin/ops/costs?'+new URLSearchParams({...filter,page:nextPage,pageSize:nextPageSize}));
   if(!valid()||!details.isConnected)return;
   const host=document.createElement('div');host.innerHTML=detailsMarkup(next);
   const changed=JSON.stringify(report.items)!==JSON.stringify(next.items)||report.total!==next.total;
   report=next;costDetailsPageSize=next.pageSize;details.replaceWith(host.firstElementChild);bindDetails();
   const refreshedAt=new Date().toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
   c.querySelector('[data-cost-refresh-status]').textContent='✓ '+refreshedAt+' 已刷新 · '+(changed?'数据已更新':'暂无变化');
  }catch(error){if(valid()&&details.isConnected)status.textContent='刷新失败：'+error.message;}
  finally{button.disabled=false;button.textContent='刷新';details.removeAttribute('aria-busy');
   if(details.isConnected){details.querySelectorAll('[data-cost-page]').forEach(control=>control.disabled=Number(control.dataset.costPage)<1||Number(control.dataset.costPage)>totalPages||Number(control.dataset.costPage)===report.page);const size=details.querySelector('[data-cost-page-size]');size.disabled=false;size.value=String(report.pageSize);}
  }
 };
 details.querySelector('[data-cost-filter-date]').onclick=()=>openCostDateFilter({filter,apply:range=>{const form=c.querySelector('[data-filters]');form.elements.from.value=range.from;form.elements.to.value=range.to;form.requestSubmit();}});
 c.querySelector('[data-cost-filter-model]').onclick=()=>filterDialog('model','模型',modelOptions,'同时更新成本汇总和调用明细，保留当前日期、用户和来源条件。选择“全部模型”可取消筛选。');
 c.querySelector('[data-cost-filter-user]').onclick=()=>filterDialog('userId','用户',c.querySelector('[data-filters] select[name="userId"]').innerHTML,'同时更新成本汇总和调用明细，保留当前模型、日期和来源条件。选择“全部用户”可取消筛选。');

 c.querySelectorAll('[data-cost-confirm]').forEach(b=>b.onclick=()=>{const r=report.items.find(v=>v.id===b.dataset.costConfirm);modal('核对服务商实际扣费',`<p class="admin-muted">${esc(r.model)} · ${time(r.completedAt)}<br>请按该记录币种填写实际扣费；免费或失败未计费可填写 0。只记录成本，不修改用户积分。</p><label>实际扣费（${r.currency==='CNY'?'人民币元':'美元额度'}）<input name="amount" type="number" min="0" max="1000000" step="0.000001" required value="${r.amountMicros===null?'':r.amountMicros/1e6}"></label><label>账单 / 请求凭证号<input name="reference" required maxlength="150" value="${esc(r.manual?.reference||r.providerRequestId||'')}"></label><label>核对说明<textarea name="reason" required maxlength="300">${esc(r.manual?.reason||'')}</textarea></label>`,v=>api('/api/admin/ops/costs/'+encodeURIComponent(r.id)+'/confirm',{amountMicros:Math.round(Number(v.amount)*1e6),reference:v.reference,reason:v.reason,revision:r.manualRevision||0}),'保存实际成本');});
 }
 bindDetails();
 c.querySelector('[data-cost-config]').onclick=()=>editConfig(config,ctx);
}
function editConfig(config,{api,modal,table}){
 const models=[...new Set([...config.imageModels,...config.textModels])];
 let rules=structuredClone(config.rules);
 const d=modal('配置模型成本',`<p class="admin-muted">图片填写每张价格；文本填写每 100 万 Token 的价格。每条单价可选择人民币或服务商额度。人民币直付成本不乘额度兑换率；填写固定调用单价，不包含账单抹零、优惠或代金券。修改单价仅对新调用生效。</p><label>每 1 美元额度的人民币购入成本<input name="conversion" type="number" min="0.000001" max="10000" step="0.000001" value="${config.cnyPerCredit??''}" placeholder="例如 1 表示 1 元买到 1 美元额度"></label><div class="admin-actions"><button class="mg-button" type="button" data-add-image>添加图片模型</button><button class="mg-button" type="button" data-add-text>添加文本模型</button></div><datalist id="cost-models">${models.map(m=>`<option value="${esc(m)}"></option>`).join('')}</datalist><div data-rates></div>`,async(v)=>{capture();await api('/api/admin/ops/costs/config',{rules,revision:config.revision,cnyPerCredit:v.conversion===''?null:Number(v.conversion)});},'保存成本配置');
 d.classList.add('admin-cost-config');const host=d.querySelector('[data-rates]');
 const priceInput=(key,value,required=true)=>`<input data-field="${key}" type="number" min="0" max="1000000" step="0.000001" value="${value===null||value===undefined?'':value/1e6}" ${required?'required':''}>`;
 function capture(){rules=[...host.querySelectorAll('[data-rate]')].map(row=>{const read=key=>row.querySelector('[data-field="'+key+'"]')?.value;const amount=key=>read(key)===''||read(key)===undefined?null:Math.round(Number(read(key))*1e6);const text=read('resolution')==='text';return {model:read('model'),resolution:read('resolution'),currency:read('currency')||'credit',...(text?{inputMicros:amount('inputMicros'),outputMicros:amount('outputMicros'),cachedInputMicros:amount('cachedInputMicros'),...(read('threshold')?{longContext:{threshold:Number(read('threshold')),inputMicros:amount('longInput'),outputMicros:amount('longOutput'),cachedInputMicros:amount('longCache')}}:{})}:{unitMicros:amount('unitMicros')})};});}
 function render(){host.innerHTML=rules.map((r,i)=>`<fieldset data-rate><legend>${r.resolution==='text'?'文本 Token 成本':'图片每张成本'}</legend><div class="admin-cost-fields"><label>模型<input data-field="model" list="cost-models" maxlength="200" required value="${esc(r.model)}"></label><label>币种<select data-field="currency"><option value="credit" ${r.currency!=='CNY'?'selected':''}>服务商额度</option><option value="CNY" ${r.currency==='CNY'?'selected':''}>人民币元</option></select></label><label>规格<select data-field="resolution">${(r.resolution==='text'?['text']:['1K','2K','4K','*']).map(v=>`<option value="${v}" ${v===r.resolution?'selected':''}>${v==='*'?'所有图片规格':v==='text'?'文本':v}</option>`).join('')}</select></label>${r.resolution==='text'?`<label>输入 / 百万 Token${priceInput('inputMicros',r.inputMicros)}</label><label>输出 / 百万 Token${priceInput('outputMicros',r.outputMicros)}</label><label>缓存读取 / 百万 Token${priceInput('cachedInputMicros',r.cachedInputMicros,false)}</label>`:`<label>金额 / 张${priceInput('unitMicros',r.unitMicros)}</label>`}</div>${r.resolution==='text'?`<details ${r.longContext?'open':''}><summary>长上下文阶梯（服务商启用时填写）</summary><div class="admin-cost-fields"><label>输入 Token 超过<input data-field="threshold" type="number" min="1" max="100000000" step="1" value="${r.longContext?.threshold||''}"></label><label>长输入 / 百万${priceInput('longInput',r.longContext?.inputMicros,false)}</label><label>长输出 / 百万${priceInput('longOutput',r.longContext?.outputMicros,false)}</label><label>长缓存读取 / 百万${priceInput('longCache',r.longContext?.cachedInputMicros,false)}</label></div></details>`:''}<button class="mg-link" type="button" data-remove="${i}">删除此单价</button></fieldset>`).join('');host.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{capture();rules.splice(Number(b.dataset.remove),1);render();});}
 d.querySelector('[data-add-image]').onclick=()=>{capture();rules.push({model:'',resolution:'*',unitMicros:null});render();};d.querySelector('[data-add-text]').onclick=()=>{capture();rules.push({model:'',resolution:'text',inputMicros:null,outputMicros:null,cachedInputMicros:null});render();};render();
}
