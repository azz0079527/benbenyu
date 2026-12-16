const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number(n||0).toLocaleString('zh-CN');
const date=s=>s?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium',hour12:false}).format(new Date(s)):'尚未登录';
const statuses={success:'成功',failed:'失败',queued:'排队中',running:'生成中',succeeded:'已完成'};
const types={adjust:'管理员调整',reserve:'任务预扣',consume:'任务结算',refund:'失败退回'};
async function api(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok)throw Error(data.error||'加载失败');if(path==='/api/admin/prices'&&body)window.dispatchEvent(new Event('shelfie-prices-updated'));return data;}
let lastWallet=0;
export async function updateWallet(){if(Date.now()-lastWallet<1500)return;lastWallet=Date.now();try{const {wallet,checkin}=await api('/api/account/summary');globalThis.ShelfieServices?.update({points:wallet.balance,...(checkin?{checkedIn:checkin.checkedIn,checkin}:{})});}catch{}}
export function connectManagement(account){
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-service-action="checkin"]'))return;
  e.preventDefault();e.stopImmediatePropagation();globalThis.ShelfieMembership?.openCenter();
 },true); if(account.role==='admin'){
  const add=()=>{const nav=document.querySelector('.sidebar .navigation-bottom nav');if(nav&&!nav.querySelector('[data-open-management]')){const b=document.createElement('button');b.className='nav-item management-nav';b.dataset.openManagement='';b.title='用户管理';b.setAttribute('aria-label','用户管理');b.innerHTML='<span class="nav-icon" aria-hidden="true">'+globalThis.ShelfieNavigation.icon('users')+'</span><span class="nav-text">用户管理</span>';b.onclick=openManagement;nav.append(b);}};
  new MutationObserver(add).observe(document.querySelector('#app'),{childList:true,subtree:true});add();
 }
 let lastPage='';const track=()=>{const page=location.hash.slice(1).split('/')[0]||'home';if(page===lastPage)return;lastPage=page;void api('/api/account/activity',{page}).catch(()=>{});};window.addEventListener('hashchange',track);track();void updateWallet();
}
export async function openManagement(options={}){
 const {user}=await api('/api/auth/session');
 if(user?.role!=='admin'||!user.adminEntry)throw Error('请使用管理员账号登录。');
 location.assign(user.adminEntry+'#'+(['users','prices','activities','ledger'].includes(options.initialTab)?options.initialTab:'users'));
}
export function renderPricing(content,data,notice){
  const table=(headers,rows)=>`<div class="mg-table-wrap"><table class="mg-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}">暂无记录</td></tr>`}</tbody></table></div>`;
  const modelLabel=v=>String(v).replace(/-flare$/i,' 快速版').replace(/-sunburst$/i,' 高级版');
  let draftRules=structuredClone(data.rules||[]);
  content.innerHTML=`<div class="mg-price-intro"><h2>模型与规格定价</h2><p>快速版（flare）和高级版（sunburst）按实际模型编号分别计价，图片支持 1K、2K、4K。AI 帮写和视觉方向分析分别计价。视觉方向分析请在下方按功能设置。先匹配下方规则，未匹配时使用功能默认价；0 为免费。</p></div><form data-prices><section class="mg-model-prices"><div class="mg-rule-tools"><label>模型编号<input data-model-add list="mg-models" placeholder="输入模型编号或选择已有模型" maxlength="200"><datalist id="mg-models">${(data.models||[]).map(m=>`<option value="${esc(m)}">${esc(modelLabel(m))}</option>`).join('')}</datalist></label><button type="button" class="mg-button" data-add-image>添加此模型 1K / 2K / 4K</button><button type="button" class="mg-button" data-add-text>添加 AI 帮写定价</button><button type="button" class="mg-button" data-add-rule>自定义规则 ＋</button></div><div data-price-rules></div><p class="mg-hint">留空积分表示尚未填写，无法保存；删除规则后恢复功能默认价。匹配优先级：指定功能优先，再匹配指定模型、指定规格。自定义尺寸最长边 ≤1536px 为 1K，≤2048px 为 2K，超过为 4K。</p></section><details class="mg-default-prices"><summary>功能默认价格（未匹配模型规则时使用）</summary><div class="mg-price-grid">${data.features.map(f=>`<label><span>${esc(f.label)}<small>积分 / ${esc(f.unit)}</small></span><input type="number" min="0" max="1000000" step="1" name="${esc(f.key)}" value="${data.prices[f.key]??''}" ${f.key==='text_visual_direction'?'placeholder="未配置"':'required'} aria-label="${esc(f.label)}积分价格"></label>`).join('')}</div></details><div class="mg-price-bottom"><span>视觉方向分析成功保存后结算，未匹配规则且默认价为空时暂停。其他功能按各自规则结算。</span><button class="mg-button mg-primary" type="submit">保存全部积分价格</button></div></form>`;
  const form=content.querySelector('form'),host=content.querySelector('[data-price-rules]');
  const matrix=document.createElement('section');matrix.className='mg-model-matrix';form.prepend(matrix);
  const imageModels=[...new Set([...(data.imageModels||[]),...(data.rules||[]).filter(r=>['1K','2K','4K'].includes(r.resolution)&&r.model!=='*').map(r=>r.model)])];
  const textModels=[...new Set([...(data.textModels||[]),...(data.rules||[]).filter(r=>r.feature==='text_help'&&r.model!=='*').map(r=>r.model)])];
  function renderMatrix(){
   const value=(feature,model,resolution)=>draftRules.find(r=>r.feature===feature&&r.model===model&&r.resolution===resolution)?.cost??'';
   const input=(feature,model,resolution)=>`<input type="number" min="0" max="1000000" step="1" data-matrix-price data-feature="${esc(feature)}" data-model="${esc(model)}" data-resolution="${resolution}" value="${value(feature,model,resolution)}" placeholder="未单独设置" aria-label="${esc(modelLabel(model))} ${resolution==='text'?'AI 帮写':resolution}积分">`;
   matrix.innerHTML=`<h3>每个图片模型的积分价格</h3><p>所有已配置模型直接列在这里。快速版和高级版分别设置，单位：积分 / 张。</p>${table(['模型 / 版本','1K 积分','2K 积分','4K 积分'],imageModels.map(model=>`<tr><td><b>${esc(modelLabel(model))}</b><small class="mg-rule-model-label">${esc(model)}</small></td>${['1K','2K','4K'].map(resolution=>`<td>${input('*',model,resolution)}</td>`).join('')}</tr>`).join(''))}<h3>AI 帮写积分</h3><p>按实际使用的文本模型计费，单位：积分 / 次模型调用。</p>${textModels.length?table(['文本模型','AI 帮写积分'],textModels.map(model=>`<tr><td>${esc(model)}</td><td>${input('text_help',model,'text')}</td></tr>`).join('')):'<p class="mg-hint">尚未配置文本模型，可在下方功能默认价格中设置 AI 帮写积分。</p>'}<p class="mg-hint">空白表示使用功能默认价格；填写 0 表示该规格免费。填写后点击底部「保存全部积分价格」生效。</p>`;
   matrix.querySelectorAll('[data-matrix-price]').forEach(el=>el.onchange=()=>{capture();const {feature,model,resolution}=el.dataset;const index=draftRules.findIndex(r=>r.feature===feature&&r.model===model&&r.resolution===resolution);if(el.value===''){if(index>=0)draftRules.splice(index,1);}else{const rule={feature,model,resolution,cost:Number(el.value)};if(index>=0)draftRules[index]=rule;else draftRules.push(rule);}rows();});
  }
  const advanced=document.createElement('details');advanced.className='mg-default-prices';advanced.innerHTML='<summary>添加其他模型 / 按功能覆盖价格</summary>';const modelSection=content.querySelector('.mg-model-prices');modelSection.before(advanced);advanced.append(modelSection);
  const options=(values,current)=>values.map(([v,label])=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(label)}</option>`).join('');
  function modelSelector(r,i){
   const ids=new Set([...(data.models||[]),...textModels,...imageModels,...draftRules.map(rule=>rule.model)]);
   ids.delete('*');ids.delete('');
   const models=[['*','所有模型'],...[...ids].filter(Boolean).map(id=>[id,modelLabel(id)]),['','手动输入模型编号…']];
   return '<select data-rule-model aria-label="规则'+(i+1)+'模型">'+options(models,r.model)+'</select>'+
    '<input data-custom-model aria-label="规则'+(i+1)+'自定义模型编号" placeholder="输入模型编号" maxlength="200" required '+(r.model?'hidden disabled':'')+'>'+
    '<small class="mg-rule-model-label">'+esc(r.model==='*'?'适用于所有模型':r.model)+'</small>';
  }
  function capture(){host.querySelectorAll('[data-price-row]').forEach((row,i)=>{draftRules[i]={feature:row.querySelector('[data-rule-feature]').value,model:row.querySelector('[data-rule-model]').value||row.querySelector('[data-custom-model]').value.trim(),resolution:row.querySelector('[data-rule-resolution]').value,cost:row.querySelector('[data-rule-cost]').value===''?null:Number(row.querySelector('[data-rule-cost]').value)};});}
  function rows(){host.innerHTML=table(['功能范围','实际模型编号 / 版本','输出规格','积分单价','操作'],draftRules.map((r,i)=>`<tr data-price-row><td><select data-rule-feature aria-label="规则${i+1}功能">${options([['*','全部功能'],...data.features.map(f=>[f.key,f.label])],r.feature)}</select></td><td>${modelSelector(r,i)}</td><td><select data-rule-resolution aria-label="规则${i+1}规格">${options([['1K','1K'],['2K','2K'],['4K','4K'],['text','文本'],['*','全部规格']],r.resolution)}</select></td><td><input type="number" data-rule-cost aria-label="规则${i+1}积分" value="${r.cost??''}" min="0" max="1000000" step="1" placeholder="填写积分" required></td><td><button type="button" class="mg-link" data-delete-rule="${i}">删除</button></td></tr>`).join(''));
   host.querySelectorAll('[data-delete-rule]').forEach(b=>b.onclick=()=>{capture();draftRules.splice(Number(b.dataset.deleteRule),1);rows();renderMatrix();});
   host.querySelectorAll('[data-rule-model]').forEach(select=>{
    const input=select.nextElementSibling,label=input.nextElementSibling;
    select.onchange=()=>{
     input.hidden=input.disabled=!!select.value;
     label.textContent=select.value==='*'?'适用于所有模型':select.value;
     if(!select.value)input.focus();
    };
   });
  }
  function add(feature,resolutions){capture();const model=content.querySelector('[data-model-add]').value.trim();if(!model){notice('请先选择或填写实际模型编号。',true);content.querySelector('[data-model-add]').focus();return;}
   for(const resolution of resolutions)if(!draftRules.some(r=>r.feature===feature&&r.model===model&&r.resolution===resolution))draftRules.push({feature,model,resolution,cost:null});rows();notice('已添加待填写规则，请输入积分后保存。');}
  content.querySelector('[data-add-image]').onclick=()=>add('*',['1K','2K','4K']);content.querySelector('[data-add-text]').onclick=()=>add('text_help',['text']);content.querySelector('[data-add-rule]').onclick=()=>{capture();draftRules.push({feature:'*',model:'*',resolution:'1K',cost:null});rows();};
  const saveStatus=document.createElement('span');saveStatus.className='mg-save-status';saveStatus.setAttribute('role','status');saveStatus.setAttribute('aria-live','polite');form.querySelector('.mg-price-bottom button').before(saveStatus);
  function feedback(message,bad=false){saveStatus.textContent=message;saveStatus.classList.toggle('bad',bad);}
  form.addEventListener('input',()=>feedback('有未保存的修改'));
  form.addEventListener('change',()=>feedback('有未保存的修改'));
  form.addEventListener('invalid',e=>{feedback('保存失败，请检查未填写或格式不正确的价格。',true);const details=e.target.closest('details');if(details)details.open=true;},true);
  rows();renderMatrix();form.onsubmit=async e=>{e.preventDefault();capture();const button=form.querySelector('[type=submit]');button.disabled=true;button.textContent='正在保存…';form.setAttribute('aria-busy','true');feedback('正在保存，请稍候…');try{const prices=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,k==='text_visual_direction'&&v===''?null:Number(v)]));const saved=await api('/api/admin/prices',{prices,rules:draftRules});data.prices=saved.prices;data.rules=saved.rules;renderMatrix();feedback('✓ 保存成功，新提交按新价格计费。');notice('模型、规格与 AI 帮写价格已保存，新提交按新规则计费。');}catch(e){feedback('保存失败：'+e.message,true);notice(e.message,true);}finally{button.disabled=false;button.textContent='保存全部积分价格';form.removeAttribute('aria-busy');}};
 }
