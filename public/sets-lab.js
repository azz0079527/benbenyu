const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let picker=null,expanded=new Set();
const executionLabels={confirm:'逐步确认 · 策划后核对并锁定文案，再生成',auto:'策划后进入待锁定 · 不会自动生成',quick:'跳过 AI 策划 · 使用预设方案，仍需锁定后生成'};
const counts=(main,detail)=>{let m=Math.max(1,Math.min(22,Math.trunc(Number(main)||1))),d=Math.max(3,Math.min(24,Math.trunc(Number(detail)||3)));m=Math.max(1,m-Math.max(0,m+d-25));return {mainCount:m,detailCount:d};};
const sum=(p,kind)=>p.freeTypes.filter(t=>t.outputKind===kind).reduce((n,t)=>n+t.count,0);
const total=p=>(p.freeTypes||[]).reduce((n,t)=>n+t.count,0);
export function hasOutputPicker(){return picker!==null;}
export function closeOutputPicker(){picker=null;expanded.clear();}
export function renderOutput(p,config){
 const mode=p.planningMode||'free',select=(key,label,options)=>`<label><span>${label}</span><select data-output-field="${key}">${options.map(([value,text,disabled])=>`<option value="${E(value)}" ${String(p[key]??'')===value?'selected':''} ${disabled?'disabled':''}>${E(text)}</option>`).join('')}</select></label>`;
 const values=list=>list.map(v=>[v,v]);
 const models=[...new Set([p.globalImageModel,...config.imageModels].filter(Boolean))];
 const row=t=>`<div class="free-type-row"><div class="lab-type-name"><strong>${E(t.name)}</strong><small>${t.outputKind==='main'?'主图':'详情页'}</small>${t.typeId==='custom'&&t.goal?`<p>${E(t.goal)}</p>`:''}</div><div class="free-type-actions"><button data-output="type-count" data-id="${E(t.id)}" data-delta="-1" aria-label="减少${E(t.name)}" ${t.count<=1?'disabled':''}>−</button><span>${t.count}</span><button data-output="type-count" data-id="${E(t.id)}" data-delta="1" aria-label="增加${E(t.name)}" ${t.count>=10||total(p)>=25?'disabled':''}>＋</button><button data-output="type-remove" data-id="${E(t.id)}" aria-label="移除${E(t.name)}">×</button></div></div>`;
 const counters=`<div class="lab-counts">${[['mainCount','主图数量',1,'▣'],['detailCount','详情页数量',3,'▤']].map(([key,label,min,icon])=>`<div class="lab-count-row"><span class="lab-count-icon">${icon}</span><strong>${label}</strong><div class="lab-counter"><button data-output="count" data-key="${key}" data-delta="-1" aria-label="减少${label}" ${p[key]<=min?'disabled':''}>−</button><input aria-label="${label}" data-output-field="${key}" type="number" min="${min}" max="${key==='mainCount'?22:24}" value="${p[key]??min}"><button data-output="count" data-key="${key}" data-delta="1" aria-label="增加${label}" ${p.mainCount+p.detailCount>=25?'disabled':''}>＋</button></div></div>`).join('')}</div>`;
 let preview='';if(mode==='category'){
 const template=config.categoryTemplates.find(t=>t.id===p.categoryTemplate);
 preview=`${select('categoryTemplate','品类模板',[['','请选择品类模板'],...config.categoryTemplates.map(t=>[t.id,t.name])])}<details data-display="template-preview"><summary>查看方向与角色预览（只读）</summary>${template?`<ol class="lab-template-preview">${Array.from({length:p.mainCount+p.detailCount},(_,i)=>{const d=config.directions.find(d=>d.id===template.directions[i%template.directions.length]);return `<li>${E(d?.name||template.directions[i%template.directions.length])} · ${i<p.mainCount?'主图':'详情'}</li>`;}).join('')}</ol>`:'<p class="lab-muted">请选择品类模板后查看预览。</p>'}</details>`;
 }
 return `<p class="lab-muted">确定图片类型、比例和生成方式。</p><div class="lab-planning-tabs" role="group" aria-label="组图方式">${[['smart','智能组图'],['free','自由组合'],['category','品类模板']].map(([value,label])=>`<button data-output="mode" data-value="${value}" aria-pressed="${mode===value}" class="${mode===value?'active':''}">${label}</button>`).join('')}</div><div class="planning-grid lab-output-grid">${select('globalImageModel','模型',[['','跟随全局模型'],...values(models)])}${select('resolution','分辨率',values(['1K','2K','4K']))}${select('mainRatio','主图',values(config.ratios))}${select('detailRatio','详情',values(config.ratios))}</div>${mode==='free'?`<div class="free-selected-types">${(p.freeTypes||[]).map(row).join('')||'<p class="lab-muted lab-empty-types">尚未选择出图类型，请先添加。</p>'}</div><button class="lab-add-output" data-output="open-picker">＋ 添加出图类型或自定义 <span>›</span></button><p class="planning-hint">已选 ${(p.freeTypes||[]).length} 种类型，共 ${total(p)} 张图片</p>`:counters+preview}<p class="lab-muted">更改设置将按官方规则保存，可能解除锁定、取消确认并使文案待刷新；已有卡片保留，重新策划后才按新设置生成。</p><div class="planning-execution">${select('executionMode','执行方式',Object.entries(executionLabels).map(([v,label])=>[v,label,v==='quick'&&mode!=='free']))}<p class="lab-muted lab-generation-environment">生成环境：${p.mode==='demo'?'演示环境':'真实模型生成'}</p></div><p class="lab-muted">三种执行方式策划后均停在待锁定，不自动生图；跳过 AI 策划不等于免费。</p><div class="lab-output-checks"><label class="lab-check"><input data-output-field="researchEnabled" type="checkbox" ${p.researchEnabled!==false?'checked':''}>策划前联网参考（会新增文本模型调用）</label><label class="lab-check"><input data-output-field="visualReviewEnabled" type="checkbox" ${p.visualReviewEnabled!==false?'checked':''}>生成后检查图片（真实生成后每图一次文本模型调用）</label></div><details data-display="research-links"><summary>指定电商参考链接（选填）</summary><textarea rows="3" data-output-field="researchLinks" maxlength="3000" placeholder="最多3个，每行一个">${E(p.researchLinks||'')}</textarea><small>展开不检索、不保存。联网参考在策划时执行。</small></details><details data-display="commerce-cases"><summary>查看已有电商案例（只读）</summary>${(p.webResearch?.sources||[]).map(s=>`<p>${E(s.title||s.url)}<br>${E(s.url)}</p>`).join('')||'<p class="lab-muted">暂无已保存案例。实验版未提供单独检索入口。</p>'}</details><details data-display="special-requirements"><summary>特殊要求（选填）</summary><textarea data-field="specialRequirements">${E(p.specialRequirements||'')}</textarea><small>仅作策划建议，不升级为确认事实。</small></details>`;
}
export function renderOutputPicker(config){
 if(!picker)return '';
 const groups=[['main','商品主图',6],['conversion','核心转化详情页',14],['trust','信任背书详情页',4],['marketing','营销素材',4]];
 return `<aside class="lab-output-picker" role="dialog" aria-label="推荐类型"><header><div><h2>推荐类型</h2><p>选择出图方向与自定义要求</p></div><button data-output="close-picker" aria-label="关闭类型选择">×</button></header><div class="lab-output-picker-scroll" data-scroll="type-picker"><section class="lab-custom-type"><h3>自定义出图方向</h3><input id="lab-custom-name" maxlength="120" placeholder="自定义方向标题"><textarea id="lab-custom-goal" maxlength="1500" rows="2" placeholder="策划要求（选填）"></textarea><label>输出角色<select id="lab-custom-kind"><option value="main">主图</option><option value="detail">详情</option></select></label><button data-output="add-custom">＋ 添加自定义方向</button></section>${groups.map(([id,title,limit])=>{const items=config.outputTypes.filter(t=>(t.group||(t.outputKind==='detail'?'conversion':'main'))===id);return `<section><h3>${title}</h3><div class="lab-output-catalog">${(expanded.has(id)?items:items.slice(0,limit)).map(t=>`<button data-output="toggle-type" data-id="${E(t.id)}" aria-pressed="${picker.some(x=>x.typeId===t.id)}"><strong>${E(t.name)}${picker.some(x=>x.typeId===t.id)?' ✓':''}</strong><small>${E(t.goal)}</small></button>`).join('')}</div>${items.length>limit?`<button data-output="more-types" data-id="${id}">${expanded.has(id)?'收起':'更多'}</button>`:''}</section>`;}).join('')}<section><h3>已添加的自定义方向</h3>${picker.filter(t=>t.typeId==='custom').map(t=>`<p>${E(t.name)} · ${t.outputKind==='main'?'主图':'详情'}<button data-output="remove-custom" data-id="${E(t.id)}">移除</button></p>`).join('')||'<p>暂无自定义方向</p>'}</section></div><footer><span>已选 ${picker.length} 种类型，共 ${picker.reduce((n,t)=>n+t.count,0)} 张</span><button class="lab-primary" data-output="complete-picker">完成选择</button></footer></aside>`;
}
// Temporary selections only update existing picker nodes; keep the workspace and scroll surface mounted.
export function updateOutputPickerSelection(root,config){
 if(!picker)return;
 root.querySelectorAll('[data-output="toggle-type"]').forEach(button=>{const type=config.outputTypes.find(t=>t.id===button.dataset.id),selected=picker.some(t=>t.typeId===button.dataset.id);button.setAttribute('aria-pressed',String(selected));const label=button.querySelector('strong');if(label&&type)label.textContent=type.name+(selected?' ✓':'');});
 const count=root.querySelector('.lab-output-picker footer>span');if(count)count.textContent='已选 '+picker.length+' 种类型，共 '+picker.reduce((n,t)=>n+t.count,0)+' 张';
}
export function outputAction(button,p,config,root){
 const action=button.dataset.output;
 if(action==='open-picker'){picker=structuredClone(p.freeTypes||[]);expanded.clear();return 'display';}
 if(action==='close-picker'){closeOutputPicker();return 'display';}
 if(action==='more-types'){expanded.has(button.dataset.id)?expanded.delete(button.dataset.id):expanded.add(button.dataset.id);return 'display';}
 const check=()=>{if(picker.length>=25||picker.reduce((n,t)=>n+t.count,0)>=25)throw Error('最多选择25种类型、共25张图片。');};
 if(action==='toggle-type'){const i=picker.findIndex(t=>t.typeId===button.dataset.id);if(i>=0)picker.splice(i,1);else{check();const t=config.outputTypes.find(t=>t.id===button.dataset.id);picker.push({...t,typeId:t.id,id:crypto.randomUUID(),count:1});}return 'display';}
 if(action==='add-custom'){const name=root.querySelector('#lab-custom-name').value.trim(),goal=root.querySelector('#lab-custom-goal').value.trim(),outputKind=root.querySelector('#lab-custom-kind').value;if(!name)throw Error('请填写自定义方向标题');if(name.length>120||goal.length>1500)throw Error('自定义方向超出字数限制');check();picker.push({id:crypto.randomUUID(),typeId:'custom',name,goal,outputKind,count:1});return 'display';}
 if(action==='remove-custom'){picker=picker.filter(t=>t.id!==button.dataset.id);return 'display';}
 if(action==='complete-picker'){p.freeTypes=structuredClone(picker);closeOutputPicker();p.mainCount=sum(p,'main');p.detailCount=sum(p,'detail');return 'save';}
 if(action==='mode'){
 const next=button.dataset.value,prev=p.planningMode||'free';if(next===prev)return 'display';
 if(prev!=='free')p.nonFreeCounts={mainCount:p.mainCount,detailCount:p.detailCount};
 if(next!=='free'){Object.assign(p,prev==='free'?counts(sum(p,'main'),sum(p,'detail')):counts(p.mainCount,p.detailCount));if(p.executionMode==='quick')p.executionMode='confirm';}else{p.mainCount=sum(p,'main');p.detailCount=sum(p,'detail');}
 p.planningMode=next;return 'save';
 }
 if(action==='type-count'||action==='type-remove'){const t=p.freeTypes.find(t=>t.id===button.dataset.id);if(!t)return 'display';if(action==='type-remove')p.freeTypes=p.freeTypes.filter(x=>x.id!==t.id);else{const n=t.count+Number(button.dataset.delta);if(n<1||n>10||total(p)+Number(button.dataset.delta)>25)return 'display';t.count=n;}p.mainCount=sum(p,'main');p.detailCount=sum(p,'detail');return 'save';}
 if(action==='count'){const key=button.dataset.key,n=p[key]+Number(button.dataset.delta);if(n<(key==='mainCount'?1:3)||p.mainCount+p.detailCount+Number(button.dataset.delta)>25)return 'display';p[key]=n;p.nonFreeCounts={mainCount:p.mainCount,detailCount:p.detailCount};return 'save';}
 return 'display';
}
export function outputChange(el,p){const key=el.dataset.outputField;if(!key)return false;if(['mainCount','detailCount'].includes(key)){Object.assign(p,counts(key==='mainCount'?el.value:p.mainCount,key==='detailCount'?el.value:p.detailCount));p.nonFreeCounts={mainCount:p.mainCount,detailCount:p.detailCount};}else p[key]=el.type==='checkbox'?el.checked:el.value;return true;}
export function outputPlanError(p){return (p.planningMode||'free')==='free'&&!p.freeTypes?.length?'请先添加出图类型':p.planningMode==='category'&&!p.categoryTemplate?'请先选择品类模板':'';}

export function confirmationLines(value){return [...new Set(String(value||'').split(/[\n；;]/).map(v=>v.trim().replace(/^参数图待确认[：:]\s*/,'')).filter(Boolean))];}
export function parameterCandidates(value){return confirmationLines(value).filter(v=>/\d/.test(v)&&!/待确认|待核对|看不清|不清晰|无法识别|冲突|建议|推荐|未提供/.test(v));}
export function mergeConfirmedParameters(existing,chosen){const known=new Set(confirmationLines(existing)),added=parameterCandidates(chosen.join('\n')).filter(v=>!known.has(v));return {text:[existing,...added].filter(Boolean).join('\n'),added};}
export function recognizedParameterConfirmation(p){return (p.assetIds||[]).some(id=>p.assetPurposes?.[id]==='spec')?mergeConfirmedParameters(p.setsConfirmation,parameterCandidates(p.specs)): {text:p.setsConfirmation||'',added:[]};}
export function briefConfirmationView(text,p={}){
 const raw=String(text||''),match=raw.match(/(^|\n)5\. 具体参数\n([\s\S]*?)(?=\n\n资料核对提醒|$)/);
 const displayParameter=value=>value.replace(/^(?:已确认|待确认|参数图待确认)[：:]\s*/,'').replace(/[（(]\s*参数图待确认\s*[）)]/g,'').trim();
 const fields=[p.material?'材质：'+p.material:'',p.temperatureRange?'温度范围：'+p.temperatureRange:''].filter(Boolean);
 const confirmed=confirmationLines(p.setsConfirmation).map(displayParameter).filter(v=>v!=='确认'&&v!=='已确认'&&!(p.material&&/^材质[：:]/.test(v))&&!(p.temperatureRange&&/^温度范围[：:]/.test(v)));
 const known=new Set([...fields,...confirmed]);
 if(!match)return known.size?[raw,'5. 具体参数\n'+[...known].join('\n')].filter(Boolean).join('\n\n'):raw;
 let lines=confirmationLines(match[2]).filter(v=>!/^图片清晰可读参数[（(]/.test(v)).map(displayParameter);
 // Dedicated confirmed fields take precedence in this display over old material/temperature prose.
 lines=lines.filter(v=>!(p.material&&/^材质[：:]/.test(v))&&!(p.temperatureRange&&/^温度范围[：:]/.test(v)));
 lines=lines.filter(v=>(v!=='未提供'||!known.size)&&v!=='确认');
 const content=[...new Set([...fields,...confirmed,...lines])].join('\n');
 return raw.replace(match[0],match[1]+'5. 具体参数\n'+content);
}
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function libraryImages(assets,projects=[],tab='recent'){
 const used=new Map();for(const p of projects)for(const id of p.assetIds||[]){const time=Date.parse(p.updatedAt||p.createdAt)||0;used.set(id,Math.max(used.get(id)||0,time));}
 return assets.filter(a=>!a.deleted&&a.url&&(!a.mime||a.mime.startsWith('image/'))&&(['recent','upload'].includes(tab)?a.source==='upload':tab==='sample'?a.source==='sample':tab==='generated'?!['upload','sample'].includes(a.source):true)).slice().sort((a,b)=>(tab==='recent'?(used.get(b.id)||Date.parse(b.createdAt)||0)-(used.get(a.id)||Date.parse(a.createdAt)||0):(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)));
}
export function addLibrarySelection(selected,id,existing,limit=6){
 if(existing.includes(id))return selected;
 if(selected.includes(id))return selected.filter(x=>x!==id);
 if(existing.length+selected.length>=limit)throw Error('每个企划最多使用 6 张图片。');
 return [...selected,id];
}
export function openLabAssetLibrary({assets,projects,selectedIds,onConfirm}){
 const existing=[...selectedIds];let chosen=[],tab='recent',submitting=false;
 const dialog=document.createElement('dialog');dialog.className='lab-asset-library';dialog.setAttribute('aria-labelledby','lab-library-heading');
 dialog.innerHTML=`<header><h2 id="lab-library-heading" class="lab-sr-only">素材库</h2><nav aria-label="素材来源">${[['all','素材库'],['recent','最近使用'],['upload','我的上传'],['generated','我的创作'],['sample','示例产品']].map(([id,name])=>`<button data-library-tab="${id}" aria-pressed="${id===tab}">${name}</button>`).join('')}</nav><button class="lab-library-close" data-library-close aria-label="关闭素材库">×</button></header><div class="lab-library-filter"><span>图片</span><p>选择图片后点击确定调用，最多 6 张。</p></div><div class="lab-library-scroll"><div class="lab-library-grid"></div></div><footer><p class="lab-library-status" role="status"></p><span class="lab-library-count"></span><button data-library-close>关闭</button><button class="lab-library-confirm" data-library-confirm disabled>确定调用</button></footer>`;
 const status=dialog.querySelector('.lab-library-status'),count=dialog.querySelector('.lab-library-count'),confirmButton=dialog.querySelector('[data-library-confirm]');
 function update(){
  count.textContent=`已添加 ${existing.length} 张 · 本次选择 ${chosen.length} 张`;
  confirmButton.disabled=submitting||!chosen.length;confirmButton.textContent=submitting?'正在添加…':'确定调用';
  dialog.querySelectorAll('[data-library-id]').forEach(button=>{const id=button.dataset.libraryId,added=existing.includes(id),checked=added||chosen.includes(id);button.setAttribute('aria-pressed',String(checked));button.disabled=submitting||added;button.querySelector('.lab-library-badge').textContent=added?'已添加':checked?'✓':'';});
 }
 function grid(){
  dialog.querySelectorAll('[data-library-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.libraryTab===tab)));
  const images=libraryImages(assets,projects,tab);
  dialog.querySelector('.lab-library-grid').innerHTML=images.length?images.map(a=>`<button class="lab-library-image" data-library-id="${escape(a.id)}" aria-label="选择 ${escape(a.name||'图片')}" title="${escape(a.name||'图片')}"><img src="${escape(a.url)}" alt="${escape(a.name||'图片')}" loading="lazy" decoding="async"><span class="lab-library-badge"></span></button>`).join(''):'<p class="lab-library-empty">暂无图片</p>';
  update();
 }
 dialog.addEventListener('cancel',event=>{if(submitting)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('click',async event=>{
  event.stopPropagation();const button=event.target.closest('button');if(!button||submitting)return;
  if(button.hasAttribute('data-library-close')){dialog.close();return;}
  if(button.dataset.libraryTab){tab=button.dataset.libraryTab;status.textContent='';grid();return;}
  if(button.dataset.libraryId){try{chosen=addLibrarySelection(chosen,button.dataset.libraryId,existing);status.textContent='';update();}catch(error){status.textContent=error.message;}return;}
  if(button.hasAttribute('data-library-confirm')&&chosen.length){
   submitting=true;update();
   try{await onConfirm([...chosen]);dialog.close();}catch(error){status.textContent=error.message;submitting=false;update();}
  }
 });
 grid();document.body.append(dialog);dialog.showModal();dialog.querySelector('[data-library-close]').focus();return dialog;
}

export function planningInProgress(p,feedback){return p?.planningStatus==='running'||feedback?.projectId===p?.id&&feedback?.status==='running';}
export function planningStatusView(p,feedback){
 const local=feedback?.projectId===p.id?feedback:null;
 const status=planningInProgress(p,feedback)?'running':local?.status||p.planningStatus;
 if(status==='running')return '<p class="lab-status" role="status" aria-live="polite">正在生成策划任务，请稍候…'+(p.cards?.length?' 当前卡片为上次结果，完成后更新。':' 完成后将在这里展示策划卡片。')+'</p>';
 if(status==='failed')return '<p class="lab-error" role="status" aria-live="polite">本次策划未完成：'+E(local?.error||p.planningError||'请稍后重试。')+'</p>';
 if(status==='succeeded'||status==='ready')return '<p class="lab-status" role="status" aria-live="polite">策划已生成，共 '+(p.cards?.length||0)+' 张卡片，请逐张核对文案。</p>';
 return '';
}
// End pure output settings helpers.
import {directionFields,directionForDisplay,directionId,manualStyle,normalizeDirection,selectedDirection as resolveDirection,updateManualStyle} from './visual-directions.js';
const css=document.createElement('link');css.rel='stylesheet';css.href='/sets-lab.css';document.head.append(css);
const root=document.querySelector('#app');let workspaceActive=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,draft,busy=false,drawerOpen=false,visualWindowOpen=false,labNavCollapsed=false,notice='',noticeError=false,planningFeedback=null;let factsReview={projectId:null,text:''};let confirmedCandidates=[];let materialReview={projectId:null,value:null,custom:false};let temperatureReview={projectId:null,value:null,custom:false};
async function api(path,method='GET',data,revision){
 const headers={'Content-Type':'application/json'};
 if(revision)headers['X-State-Revision']=revision;
 const r=await fetch(path,{method,headers,...(data?{body:JSON.stringify(data)}:{})});const v=await r.json();if(!r.ok)throw Error(v.error||'操作失败');return v;}
function dimensionStatus(j){const d=j.dimensionCheck;if(!d)return '<p class="lab-muted">实际像素尚未核验</p>';return '<p class="'+(d.status==='passed'?'lab-muted':'lab-error')+'">尺寸'+(d.status==='passed'?'合格':d.status==='mismatch'?'不符':'无法核验')+'：实际 '+esc(d.width||'?')+'×'+esc(d.height||'?')+'，卡片 '+esc(d.cardSize)+'，请求 '+esc(d.requestSize)+(d.status==='passed'?'':'；原图保留，生成已结算，不能确认')+'</p>';}
const endpoint=()=>'/api/sets-lab/projects/'+draft.id;
async function refresh(){state=await api('/api/state');if(draft?.id)draft=state.projects.find(p=>p.id===draft.id)||draft;}
async function create(){draft=await api('/api/sets-lab/projects','POST',{kind:'setsLab',name:'策略实验 · 新商品',planningMode:'free',freeTypes:[],executionMode:'confirm',researchEnabled:true,visualReviewEnabled:true,mode:'live'});history.replaceState(null,'','#sets-lab/'+draft.id);await refresh();}
function capture(){if(!draft)return;root.querySelectorAll('[data-field]').forEach(el=>{const key=el.dataset.field;if(key==='style'){updateManualStyle(draft,el.value);return;}if(key==='brief'&&el.value===briefConfirmationView(draft.brief,state.projects.find(p=>p.id===draft.id)))return;if(key==='setsConfirmation'&&el.value===confirmationLines(draft[key]).join('\n'))return;draft[key]=el.type==='checkbox'?el.checked:el.value;});root.querySelectorAll('[data-card]').forEach(el=>{const c=draft.cards.find(c=>c.id===el.dataset.card);if(el.dataset.copy){c.lockedCopy??={headline:'',sellingLine:'',paramText:''};if(c.lockedCopy[el.dataset.copy]!==el.value)c.copyLocked=false;c.lockedCopy[el.dataset.copy]=el.value;}else c[el.dataset.key]=el.type==='checkbox'?el.checked:el.value;});}
async function save(){if(!draft)return;capture();draft=await api(endpoint(),'PUT',draft);state.projects=state.projects.map(p=>p.id===draft.id?draft:p);}
export async function saveBeforePageRefresh(){
  if(!workspaceActive||!draft)return;
  capture();
  const saved=state.projects.find(p=>p.id===draft.id);
  if(JSON.stringify(draft)===JSON.stringify(saved))return;
  if(busy||draft.planningStatus==='running')throw Error('请等当前操作完成后，再刷新页面。');
  await save();
}
async function run(fn,{refreshState=true,action=''}={}){if(busy||draft?.planningStatus==='running')return;busy=true;notice='';noticeError=false;capture();if(action==='plan'){planningFeedback={projectId:draft.id,status:'running'};drawerOpen=true;visualWindowOpen=false;}render();try{await fn();if(refreshState)await refresh();if(action==='plan')planningFeedback={projectId:draft.id,status:'succeeded'};}catch(e){notice=e.message;noticeError=true;if(action==='plan')planningFeedback={projectId:draft.id,status:'failed',error:e.message};try{await refresh();}catch{}}finally{busy=false;render();}}
const input=(key,label,type='text')=>`<label>${label}<input data-field="${key}" type="${type}" value="${esc(draft[key])}"></label>`;
const area=(key,label,hint='')=>`<label>${label}<textarea data-field="${key}" rows="${key==='brief'?10:5}">${esc(key==='setsConfirmation'?confirmationLines(draft[key]).join('\n'):key==='brief'?briefConfirmationView(draft[key],state.projects.find(p=>p.id===draft.id)):key==='style'?manualStyle(draft):draft[key])}</textarea>${hint?`<small>${hint}</small>`:''}</label>`;
const select=(key,label,values)=>`<label>${label}<select data-field="${key}">${values.map(v=>`<option value="${esc(v)}" ${draft[key]===v?'selected':''}>${esc(({confirm:'逐步确认（默认）',auto:'确认主图后连续生成',quick:'免费预设策划',live:'真实模型生成',demo:'免费演示'})[v]||v||'使用系统模型')}</option>`).join('')}</select></label>`;
function factDraft(){return factsReview.projectId===draft.id?factsReview.text:draft.setsConfirmation||'';}
async function saveFacts(){
 capture();const values={setsConfirmation:factDraft(),material:materialChoice().value,temperatureRange:temperatureChoice().value};
 draft=await api(endpoint(),'PUT',{...draft,...values});state.projects=state.projects.map(p=>p.id===draft.id?draft:p);
 factsReview={projectId:null,text:''};materialReview={projectId:null,value:null,custom:false};temperatureReview={projectId:null,value:null,custom:false};notice='核对资料已保存为确认事实，请留意卡片待刷新状态。';
}
function materialChoice(){return materialReview.projectId===draft.id?materialReview:{projectId:draft.id,value:draft.material||'',custom:false};}
function materialControl(){
 const choice=materialChoice(),options=[...new Set([draft.material,...(draft.materialRecommendations||[]).map(m=>m.name)].filter(Boolean))];
 return `<label>材质（选填，保存后确认）<select data-material-choice><option value="">请选择材质</option>${options.map(v=>`<option value="${esc(v)}" ${!choice.custom&&choice.value===v?'selected':''}>${esc(v)}</option>`).join('')}<option value="__custom__" ${choice.custom?'selected':''}>自定义材质</option></select>${choice.custom?`<input data-material-custom aria-label="自定义材质" maxlength="120" value="${esc(choice.value)}" placeholder="填写完成后保存确认">`:''}</label>`;
}

function temperatureChoice(){return temperatureReview.projectId===draft.id?temperatureReview:{projectId:draft.id,value:draft.temperatureRange||'',custom:false};}
function temperatureControl(){
 const choice=temperatureChoice(),options=[...new Set([draft.temperatureRange,...(draft.temperatureRecommendations||[]).map(m=>m.name)].filter(Boolean))];
 return `<label>温度范围（选填，保存后确认）<select data-temperature-choice><option value="">请选择温度范围</option>${options.map(v=>`<option value="${esc(v)}" ${!choice.custom&&choice.value===v?'selected':''}>${esc(v)}</option>`).join('')}<option value="__custom__" ${choice.custom?'selected':''}>自定义温度范围</option></select>${choice.custom?`<input data-temperature-custom aria-label="自定义温度范围" maxlength="120" value="${esc(choice.value)}" placeholder="填写完成后保存确认">`:''}</label>`;
}

function selectConfirmedFact(key,value,custom=false){
 if(busy)return;
 capture();const review={projectId:draft.id,value:value==='__custom__'?'':value.trim(),custom:custom||value==='__custom__'};
 if(key==='material')materialReview=review;else temperatureReview=review;
 if(value==='__custom__'||custom&&!review.value){render();return;}
 notice='选择尚未保存，请核对后点击保存确认资料。';render();
}
function panel(step){
 if(step===0)return `<p class="lab-muted lab-material-intro">上传商品原图，补充已确认的商品信息。</p><div class="lab-asset-caption"><span>商品图片</span><span>${draft.assetIds.length} / 6</span></div><div class="lab-asset-drop" data-asset-drop><div class="lab-assets">${draft.assetIds.map(id=>{const a=state.assets.find(a=>a.id===id);return `<article><img src="${esc(a?.url)}" alt="${esc(a?.name||'商品素材')}"><button class="lab-asset-remove" data-remove="${esc(id)}" aria-label="移除${esc(a?.name||'图片')}" title="移除图片">×</button><select data-purpose="${esc(id)}" aria-label="${esc(a?.name||'图片')}用途"><option value="product">商品图</option><option value="spec" ${draft.assetPurposes?.[id]==='spec'?'selected':''}>参数图</option></select></article>`;}).join('')}${draft.assetIds.length<6?'<div class="lab-asset-add"><label class="lab-local-upload" for="lab-upload"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2m-3 3 3-3 3 3M3 9v4h10V9"/></svg>本地上传<input id="lab-upload" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="本地上传商品图片"></label><button class="lab-library-upload" data-action="library"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1"/><circle cx="5.5" cy="6" r="1"/><path d="m3 12 4-4 2 2 2-2 3 3"/></svg>资产库</button><small>或拖入文件</small></div>':''}</div></div><p class="lab-muted lab-asset-help">商品图：用于生成；参数图：仅提取资料。</p><p class="lab-muted lab-asset-help">最多 6 张，JPG / PNG / WebP，每张不超过 10MB。</p>${input('product','商品名称')}`;
 if(step===2)return `<button data-action="analyze">AI 帮写五项资料</button>${area('brief','商品理解与卖点','参数图读数需在确认事实中核对并保存；材质、温度候选未保存前不作事实，人群和场景仍为建议。')}<div class="lab-toolbar">${select('market','目标市场',Object.keys(state.config.markets))}${select('platform','销售平台',state.config.markets[draft.market]||state.config.markets['中国大陆'])}${select('language','文案语言',state.config.languages)}</div>`;
 if(step===3)return `<button data-action="visual">探索三个视觉方向</button><p class="lab-muted">探索结果在此展示，选用后左侧显示方向标题。</p><div class="lab-directions">${(draft.styleDirections||[]).map(d=>`<article><h3>${esc(d.title)}</h3>${directionDetails(d)}<button data-style="${esc(directionId(d))}">${draft.selectedStyleDirectionId===directionId(d)?(draft.selectedStyleDirection?.needsReview?'重新确认方向':'已选中'):'选用此方向'}</button></article>`).join('')||'<p class="lab-muted">尚无探索结果，可探索方向或直接编辑风格。</p>'}</div><details data-display="visual-style-edit"><summary>编辑完整风格</summary>${area('style','视觉风格偏好')}<button data-action="save">保存风格</button></details>`;
 if(step===4)return renderOutput(draft,state.config);
 if(step===5)return `${draft.outputNeedsReplan?'<p class="lab-error">出图设置已变更：需重新策划后，卡片才会按新设置生成；当前展示上次结果。</p>':''}<p class="lab-plan-note">逐张核对并锁定；参数说明按现行规则保留。</p>${planningStatusView(draft,planningFeedback)}<section class="lab-guidance"><h3>统一指导</h3><strong>${esc(selectedDirection()?.title||'尚未选择视觉方向')}</strong><p class="lab-guidance-points">${esc(styleSummary())}</p><details data-display="guidance"><summary>查看完整风格与整套指导</summary><div class="lab-guidance-full"><p>${esc(manualStyle(draft)||'尚未填写手动风格')}</p><p>${esc(draft.globalVisualDirection||'尚无整套指导')}</p></div></details></section><div class="lab-cards">${draft.cards.map(c=>`<article class="plan-card"><h3>${esc(c.title)}</h3><div class="lab-card-meta"><p class="lab-muted">${esc(c.taskSource)} · ${c.copyLocked?'文案已锁定':'文案未锁定'} · ${c.imageConfirmed?'成图已确认':'成图未确认'}</p><label class="lab-check"><input type="checkbox" data-card="${c.id}" data-key="selected" ${c.selected?'checked':''}>选中此图</label></div><label class="lab-card-field">主题与构图<textarea rows="3" data-card="${c.id}" data-key="description">${esc(c.description)}</textarea></label>${['headline','sellingLine','paramText'].map((k,i)=>`<label class="lab-card-field">${['标题','卖点文案','参数文案'][i]}${k==='headline'?`<input type="text" data-card="${c.id}" data-copy="${k}" value="${esc(c.lockedCopy?.[k])}">`:`<textarea rows="${k==='sellingLine'?2:Math.max(1,(c.lockedCopy?.[k]||'').split('\n').length)}" data-card="${c.id}" data-copy="${k}"${k==='paramText'?` style="height:${Math.max(40,20+20*(c.lockedCopy?.[k]||'').split('\n').length)}px"`:''}>${esc(c.lockedCopy?.[k])}</textarea>`}</label>`).join('')}${c.copyNeedsRefresh?`<p class="lab-error">确认资料已变更：先手改旧数值与构图说明，点击检查并刷新，再按新确认栏逐字核对、锁定；主图须重新生成并确认后才能延展。</p>`:''}<div class="lab-card-actions"><button data-refresh-copy="${c.id}">检查并刷新已编辑文案</button><button class="lab-primary" data-lock="${c.id}">${c.copyLocked?'文案已锁定':'确认并锁定文案'}</button></div></article>`).join('')}</div>`;
 const jobs=state.jobs.filter(j=>j.projectId===draft.id);const batches=[...new Set(jobs.map(j=>j.batchId))].map(id=>jobs.filter(j=>j.batchId===id));
 return `<div class="lab-toolbar"><button class="lab-primary" data-action="mains">生成已选主图</button><button data-action="details">生成已选详情</button><button data-action="refresh">刷新结果</button></div><p class="lab-muted">详情提交前必须确认全部已选主图。重做主图会清除确认，需要再次确认。</p>${!jobs.length?'<p class="lab-empty">当前实验企划还没有生成结果</p>':''}${batches.map((group,index)=>`<section class="lab-batch"><header><h3>生成批次 ${batches.length-index}</h3><span>${group.length} 个任务</span></header><div class="lab-results">${group.map(j=>`<article><h3>${esc(j.title)}</h3><p>${esc({queued:'等待生成',running:'生成中',succeeded:'已完成',failed:'失败'}[j.status])}${j.mode==='demo'?' · 演示结果':''}</p>${j.resultId?`${dimensionStatus(j)}<img src="/files/${esc(j.resultId)}" alt="${esc(j.title)}"><div class="lab-toolbar"><a href="/files/${esc(j.resultId)}" download>下载图片</a><a href="/api/batches/${esc(j.batchId)}/export">打包下载</a></div><div class="lab-toolbar">${j.task?.outputKind==='main'&&!j.textEdit?`<button data-confirm="${j.id}" ${j.dimensionCheck&&j.dimensionCheck.status!=='passed'?'disabled':''}>${draft.cards.find(c=>c.id===j.cardId)?.confirmedJobId===j.id?'主图已确认':'确认当前主图'}</button>`:''}<button data-review="${j.id}">成图检查</button><button data-edit="${j.id}">编辑文字</button></div>`:''}${j.status==='failed'?`<p class="lab-error">${esc(j.error)}</p><button data-retry="${j.id}">重试此图</button>`:''}${j.visualReview?`<pre>${esc(JSON.stringify(j.visualReview,null,2))}</pre>`:''}</article>`).join('')}</div></section>`).join('')}`;
}
function selectedDirection(){return resolveDirection(draft);}
function directionDetails(direction){const row=directionForDisplay(direction);return `<details><summary>查看方向详情</summary><dl>${Object.entries(directionFields).map(([key,label])=>`<dt>${esc(label)}</dt><dd>${esc(row[key])}</dd>`).join('')}</dl></details>`;}
function styleSummary(){const title=selectedDirection()?.title;return (manualStyle(draft)||selectedDirection()?.visualHook||'尚未填写风格要点').split('\n').filter(line=>line.trim()&&line.trim()!==title).slice(0,3).map(line=>line.split('。')[0]).join('。\n');}
const labNavigation={icon(name){const paths={"home":"<path d=\"m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9\"/>","store":"<path d=\"M4 10v11h16V10M3 5h18l-1 5a3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0L3 5ZM5 5l1-3h12l1 3M9 21v-7h6v7\"/>","image":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"8\" cy=\"8\" r=\"1.5\"/><path d=\"m3 17 5-5 4 4 4-6 5 6\"/>","video":"<rect x=\"3\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"m15 10 6-4v12l-6-4\"/>","layout":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 8h18M10 8v13\"/>","spark":"<path d=\"m10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5ZM20 2v5M17.5 4.5h5\"/>","user":"<circle cx=\"12\" cy=\"7\" r=\"3.5\"/><path d=\"M4 21c0-4 3.6-7 8-7s8 3 8 7\"/>","users":"<circle cx=\"8\" cy=\"7\" r=\"3\"/><circle cx=\"18\" cy=\"8\" r=\"2.5\"/><path d=\"M2 21v-1a6 6 0 0 1 12 0v1M15 15a5 5 0 0 1 7 5v1\"/>","works":"<g fill=\"currentColor\" stroke=\"none\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/></g>","upload":"<path d=\"M12 17V3m-6 6 6-6 6 6M3 16v5h18v-5\"/>","heart":"<path d=\"M20.7 5.3a5 5 0 0 0-7.1 0L12 6.9l-1.6-1.6a5 5 0 0 0-7.1 7.1L12 21l8.7-8.6a5 5 0 0 0 0-7.1Z\"/>","layers":"<rect x=\"3\" y=\"9\" width=\"16\" height=\"12\" rx=\"1.5\"/><path d=\"M5 9V5h16v12M7 5V2h15v11\"/>","file":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M8 7h8M8 11h8M8 15h8M8 19h5\"/>","sliders":"<path d=\"M3 7h4m4 0h10M3 17h10m4 0h4\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/><circle cx=\"15\" cy=\"17\" r=\"2\"/>","order":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9h18M7 14h5M7 17h3\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 6v6l4 2\"/>"};return '<svg class="navigation-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.user)+'</svg>';}};
function originalSetsRoute(){const route=sessionStorage.getItem('setsLabReturnRoute');return /^#sets\/[a-zA-Z0-9-]+$/.test(route||'')?route:'#sets';}
function navigation(){const items=[['home','创作工作台','home'],['sets','电商模块','store'],['smart','AI商品图','image'],['video','视频工作台','video'],['templates','灵感模板','layout'],['agent','Agent / 画板','spark']];return '<aside class="sidebar"><a class="brand" href="#home" aria-label="Shelfie 首页"><img class="shelfie-brand-icon" src="/brand-icon.svg" alt=""></a><nav class="primary-navigation" aria-label="主导航">'+items.map(([route,label,icon])=>'<a href="'+(route==='sets'?originalSetsRoute():'#'+route)+'" class="nav-item '+(route==='sets'?'active':'')+'"><span class="nav-icon">'+labNavigation.icon(icon)+'</span><span class="nav-text">'+label+'</span></a>').join('')+'</nav><div class="navigation-bottom"><nav><a class="nav-item" href="#my"><span class="nav-icon">'+labNavigation.icon('user')+'</span><span class="nav-text">我的</span></a></nav></div></aside><nav class="ecommerce-subnav" aria-label="电商模块二级目录"><button type="button" class="ecommerce-collapse" data-action="toggle-ecommerce" title="'+(labNavCollapsed?'展开导航':'收起导航')+'" aria-label="'+(labNavCollapsed?'展开导航':'收起导航')+'" aria-expanded="'+!labNavCollapsed+'"><span aria-hidden="true">'+(labNavCollapsed?'›':'‹')+'</span></button><a href="'+originalSetsRoute()+'">电商套图</a><a class="active" href="#sets-lab/'+esc(draft.id)+'" aria-current="page">策略实验版</a><a href="#clothing">服装套图</a><a href="#aplus">A+详情页</a><a href="#replica">图像复刻</a></nav>';}
function render(){
 if(!workspaceActive)return;
 if(!draft){renderEmpty();return;}
 root.className='lab-app page-sets ecommerce-open'+(labNavCollapsed?' ecommerce-collapsed':'');
 const shell=root.querySelector(':scope>.sidebar'),subnav=root.querySelector(':scope>.ecommerce-subnav');
 const scrolls=[...root.querySelectorAll('[data-scroll]')].map(e=>[e.dataset.scroll,e.scrollTop]);
 const opened=new Set([...root.querySelectorAll('details[data-display][open]')].map(e=>e.dataset.display));
 root.innerHTML=`${navigation()}
 <main class="lab-main"><header class="lab-topbar"><h1>策略实验版</h1><div class="lab-workspace-actions"><details class="lab-project-picker" data-display="projects"><summary>实验企划列表</summary><div class="lab-project-menu"><button data-action="new">新建实验企划</button><div class="lab-projects">${state.projects.filter(p=>p.kind==='setsLab').map(p=>`<button data-project="${esc(p.id)}" ${p.id===draft.id?'aria-current="page"':''}>${esc(p.name||p.product||'未命名企划')}</button>`).join('')}</div></div></details><button data-action="save">保存企划</button></div></header>
 <div class="sets-workspace"><div class="workspace">
 <section class="form-panel" aria-label="创作简报"><div class="brief-panels" data-scroll="brief">
 <section class="brief-section"><div class="lab-material-heading"><h2>商品与素材</h2><button class="lab-material-reset" data-action="reset-materials" title="重置参数" aria-label="重置参数">↺</button></div>${panel(0)}<div class="lab-two-fields">${materialControl()}${temperatureControl()}</div>
 <section class="lab-facts"><h3>确认事实</h3><p class="lab-muted">当前已保存：${esc([draft.setsConfirmation,draft.material,draft.temperatureRange].filter(Boolean).join('；')||'尚无确认事实')}</p><label>参数核对（识别候选仅预填，保存后才成为事实）<textarea data-fact-review rows="3">${esc(factDraft())}</textarea></label><button data-action="save-facts">保存确认资料</button></section><h3 class="lab-subheading">商品理解与卖点</h3>${panel(2)}</section>
 <section class="brief-section lab-visual" aria-label="视觉方向"><h2>视觉方向</h2><strong class="lab-visual-title">${esc(selectedDirection()?.title||manualStyle(draft).split('\n').find(line=>line.trim())?.slice(0,60)||'尚未选择方向')}</strong><div class="lab-visual-actions"><button data-action="visual">探索方向</button><button data-visual-view="open">查看方向与风格</button></div></section>
 <section class="brief-section combined-output-settings" aria-label="出图设置"><h2>出图设置</h2>${panel(4)}</section>
 </div><div class="brief-submit"><p role="status" class="lab-status ${noticeError?'lab-error':''}">${esc(planningInProgress(draft,planningFeedback)?'策划生成中，请稍候…':busy?'正在处理，请保持页面打开…':notice||'独立实验企划 · 不与原模块混用')}</p><button class="lab-primary" data-action="plan">生成策划任务</button><button data-view="open">查看策划方案（${draft.cards.length}）</button></div></section>
 <section class="results-panel" aria-label="生成结果"><header class="lab-results-heading"><div><h2>生成结果</h2><p class="lab-muted">${esc(draft.name)} · ${state.jobs.filter(j=>j.projectId===draft.id).length} 个任务</p></div></header><div id="lab-results-content" data-scroll="results">${panel(6)}</div></section>
 </div></div></main>
 <button class="plan-drawer-tab" data-view="open" aria-controls="lab-plan-drawer" aria-expanded="${drawerOpen}"><span>策划方案</span><b>${draft.cards.length}</b></button>
 <aside id="lab-plan-drawer" class="plan-drawer" aria-label="策划方案" ${drawerOpen?'':'hidden'}><header class="plan-drawer-header"><div><h2>策划方案</h2><p>仅当前实验企划 · ${draft.cards.length} 张卡片</p></div><div class="lab-plan-header-actions"><button data-action="plan">生成策划任务</button><button data-action="export">导出企划</button></div><button data-view="close" aria-label="关闭策划方案">×</button></header><div class="plan-drawer-scroll" data-scroll="plan">${panel(5)}<div class="generate-bar"><button class="lab-primary" data-action="mains">生成已选主图</button><button data-action="details">生成已选详情</button><small>全部已选主图生成并确认后，才能延展详情。</small></div></div></aside><button class="plan-drawer-tab lab-visual-tab" data-visual-view="open" aria-controls="lab-visual-window" aria-expanded="${visualWindowOpen}"><i aria-hidden="true">✣</i><span>视觉方向</span></button><aside id="lab-visual-window" class="plan-drawer lab-visual-window" aria-label="视觉方向窗口" ${visualWindowOpen?'':'hidden'}><header class="plan-drawer-header"><div><h2>视觉方向</h2><p>探索结果与风格编辑</p></div><button data-visual-view="close" aria-label="关闭视觉方向">×</button></header><div class="plan-drawer-scroll" data-scroll="visual-window"><p class="lab-status ${noticeError?'lab-error':''}" role="status">${esc(busy?'正在处理，请保持页面打开…':notice)}</p>${panel(3)}</div></aside>${renderOutputPicker(state.config)}`;
 const directionDock=document.createElement('nav');directionDock.className='lab-window-dock';directionDock.setAttribute('aria-label','方向与策划窗口');
 directionDock.append(root.querySelector('.lab-visual-tab'),root.querySelector('.plan-drawer-tab[data-view]'));root.querySelector('.workspace').append(directionDock);
 if(shell)root.querySelector(':scope>.sidebar').replaceWith(shell);
 if(subnav){subnav.innerHTML=root.querySelector(':scope>.ecommerce-subnav').innerHTML;root.querySelector(':scope>.ecommerce-subnav').replaceWith(subnav);}
 root.querySelectorAll('details[data-display]').forEach(e=>{e.open=opened.has(e.dataset.display);});
 for(const [key,top]of scrolls){const el=root.querySelector('[data-scroll="'+key+'"]');if(el)el.scrollTop=top;}
 root.querySelectorAll('button,input,textarea,select').forEach(e=>{if((busy||draft.planningStatus==='running')&&!e.matches('[data-visual-view],[data-view],[data-action="toggle-ecommerce"]'))e.disabled=true;});
 root.querySelectorAll('[data-action="plan"]').forEach(button=>{if(planningInProgress(draft,planningFeedback)){button.disabled=true;button.textContent='策划生成中…';}});
}
// Display-only drawer operations never capture, save, plan, lock or confirm.
function setDrawer(open){if(open&&visualWindowOpen)setVisualWindow(false);drawerOpen=open;root.querySelector('#lab-plan-drawer').hidden=!open;root.querySelector('.plan-drawer-tab[data-view]').setAttribute('aria-expanded',String(open));const target=root.querySelector(open?'[data-view="close"]':'.plan-drawer-tab[data-view]');target.focus();}
function setVisualWindow(open){if(open&&drawerOpen)setDrawer(false);visualWindowOpen=open;root.querySelector('#lab-visual-window').hidden=!open;root.querySelector('.lab-visual-tab').setAttribute('aria-expanded',String(open));root.querySelector(open?'[data-visual-view="close"]':'.lab-visual-tab').focus();}
const resetPromptKey='shelfie-sets-lab-reset-skip-day';
function resetPromptDay(){const now=new Date();return [now.getFullYear(),now.getMonth()+1,now.getDate()].join('-');}
function resetLabWorkspace(){return run(async()=>{await create();confirmedCandidates=[];materialReview={projectId:null,value:null,custom:false};temperatureReview={projectId:null,value:null,custom:false};drawerOpen=false;closeOutputPicker();notice='已打开空白实验企划，原企划和历史成图已保留。';});}
function openLabReset(){
 let skip=false;try{skip=localStorage.getItem(resetPromptKey)===resetPromptDay();}catch{}
 if(skip){resetLabWorkspace();return;}
 const projectId=draft.id,dialog=document.createElement('dialog');dialog.className='lab-reset-dialog';dialog.setAttribute('aria-labelledby','lab-reset-title');
 dialog.innerHTML=`<button class="dialog-close" data-lab-reset-close aria-label="关闭弹窗">×</button><section class="reset-confirm"><h2 id="lab-reset-title">重置参数</h2><div class="reset-confirm-message"><span aria-hidden="true">!</span><div><p>确定要清空当前面板的商品资料和策划内容吗？</p><small>清空已上传的图片、商品名称、材质、卖点、视觉分析与策划方案，出图设置恢复默认。素材库、已生成图片和历史记录会保留。</small><label><input type="checkbox" data-lab-reset-skip>今天不再提示</label></div></div><div class="reset-confirm-actions"><button class="outline" data-lab-reset-close>取消</button><button class="primary" data-lab-reset-confirm>重置</button></div></section>`;
 dialog.addEventListener('close',()=>{dialog.remove();if(workspaceActive)root.querySelector('[data-action="reset-materials"]')?.focus();},{once:true});
 dialog.addEventListener('click',e=>{e.stopPropagation();const button=e.target.closest('button');if(!button)return;if(button.hasAttribute('data-lab-reset-close')){dialog.close();return;}if(!button.hasAttribute('data-lab-reset-confirm'))return;if(!workspaceActive||busy||draft.id!==projectId){dialog.close();return;}if(dialog.querySelector('[data-lab-reset-skip]').checked){try{localStorage.setItem(resetPromptKey,resetPromptDay());}catch{}}dialog.close();resetLabWorkspace();});
 document.body.append(dialog);dialog.showModal();dialog.querySelector('.reset-confirm-actions [data-lab-reset-close]').focus();
}
root.addEventListener('keydown',e=>{if(!workspaceActive)return;if(e.key==='Escape'&&hasOutputPicker()){closeOutputPicker();render();return;}if(e.key==='Escape'&&visualWindowOpen){setVisualWindow(false);return;}if(e.key==='Escape'&&drawerOpen)setDrawer(false);});
root.addEventListener('input',e=>{if(!workspaceActive)return;if(e.target.dataset.copy){const c=draft.cards.find(c=>c.id===e.target.dataset.card);if(c)c.copyLocked=false;}});
async function uploadLabFiles(files){
 if(busy||!files.length)return;
 if(draft.assetIds.length+files.length>6){notice='最多 6 张素材。';noticeError=true;render();return;}
 if(files.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>10*1024*1024)){notice='请使用 JPG / PNG / WebP 图片，每张不超过 10MB。';noticeError=true;render();return;}
 await run(async()=>{for(const f of files){const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f);});const a=await api('/api/assets','POST',{name:f.name,data});draft.assetIds.push(a.id);draft.assetPurposes[a.id]='product';}await save();});
}
root.addEventListener('dragover',e=>{if(!workspaceActive||!e.target.closest('[data-asset-drop]'))return;e.preventDefault();if(!busy)e.target.closest('[data-asset-drop]').classList.add('drag-over');});
root.addEventListener('dragleave',e=>{const drop=e.target.closest('[data-asset-drop]');if(drop&&!drop.contains(e.relatedTarget))drop.classList.remove('drag-over');});
root.addEventListener('drop',e=>{if(!workspaceActive||!e.target.closest('[data-asset-drop]'))return;e.preventDefault();e.stopPropagation();e.target.closest('[data-asset-drop]').classList.remove('drag-over');uploadLabFiles([...e.dataTransfer.files]);});
root.addEventListener('change',e=>{if(!workspaceActive)return;if(busy)return;if(e.target.hasAttribute('data-fact-review')){factsReview={projectId:draft.id,text:e.target.value};return;}if(e.target.hasAttribute('data-material-choice')){selectConfirmedFact('material',e.target.value);return;}if(e.target.hasAttribute('data-material-custom')){selectConfirmedFact('material',e.target.value,true);return;}if(e.target.hasAttribute('data-temperature-choice')){selectConfirmedFact('temperatureRange',e.target.value);return;}if(e.target.hasAttribute('data-temperature-custom')){selectConfirmedFact('temperatureRange',e.target.value,true);return;}if(e.target.dataset.outputField){run(async()=>{outputChange(e.target,draft);await save();notice='出图设置已保存；已有卡片保留，需重新策划后按新设置生成。';},{refreshState:false});return;}capture();if(e.target.dataset.candidate!==undefined)confirmedCandidates=[...root.querySelectorAll('[data-candidate]:checked')].map(el=>el.dataset.candidate);if(e.target.dataset.purpose)draft.assetPurposes[e.target.dataset.purpose]=e.target.value;if(e.target.dataset.type){const t=state.config.outputTypes.find(t=>t.id===e.target.dataset.type);draft.freeTypes=draft.freeTypes.filter(x=>x.typeId!==t.id);if(+e.target.value>0)draft.freeTypes.push({...t,id:crypto.randomUUID(),typeId:t.id,count:+e.target.value});}if(e.target.dataset.field==='market'){draft.platform=state.config.markets[draft.market][0];render();}if(e.target.id==='lab-upload')uploadLabFiles([...e.target.files]);});
root.addEventListener('click',e=>{if(!workspaceActive)return;const t=e.target.closest('button');if(!t)return;if(t.dataset.visualView){setVisualWindow(t.dataset.visualView==='open');return;}if(t.dataset.view){setDrawer(t.dataset.view==='open');return;}if(t.dataset.action==='toggle-ecommerce'){const collapsed=root.classList.toggle('ecommerce-collapsed');labNavCollapsed=collapsed;t.setAttribute('aria-expanded',String(!collapsed));t.setAttribute('aria-label',collapsed?'展开导航':'收起导航');t.title=collapsed?'展开导航':'收起导航';t.firstElementChild.textContent=collapsed?'›':'‹';return;}if(busy||draft?.planningStatus==='running')return;
 if(t.dataset.action==='library'){const projectId=draft.id;openLabAssetLibrary({assets:state.assets,projects:state.projects,selectedIds:draft.assetIds,onConfirm:async ids=>{if(!workspaceActive||draft.id!==projectId||busy)throw Error('当前企划已变化，请关闭后重新选择。');const additions=ids.filter(id=>state.assets.some(a=>a.id===id&&!a.deleted)&&!draft.assetIds.includes(id));if(draft.assetIds.length+additions.length>6)throw Error('每个企划最多使用 6 张图片。');await run(async()=>{draft.assetIds.push(...additions);for(const id of additions)draft.assetPurposes[id]='product';await save();});if(noticeError)throw Error(notice);}});return;}
 if(t.dataset.action==='reset-materials'){openLabReset();return;}if(t.dataset.action==='visual')setVisualWindow(true);
 if(t.dataset.output){try{capture();const result=outputAction(t,draft,state.config,root);if(t.dataset.output==='open-picker')drawerOpen=false;if(result==='save')run(async()=>{await save();notice='出图设置已保存；请留意文案待刷新和确认状态，重新策划后按新设置生成。';},{refreshState:false});else if(t.dataset.output==='toggle-type')updateOutputPickerSelection(root,state.config);else render();}catch(error){notice=error.message;noticeError=true;render();}return;}
 if(t.dataset.action==='plan'){const error=outputPlanError(draft);if(error){notice=error;noticeError=true;render();return;}}
 if(t.closest('.sidebar,.ecommerce-subnav')){if(t.dataset.action==='toggle-ecommerce'){const collapsed=root.classList.toggle('ecommerce-collapsed');labNavCollapsed=collapsed;t.setAttribute('aria-expanded',String(!collapsed));t.setAttribute('aria-label',collapsed?'展开导航':'收起导航');t.title=collapsed?'展开导航':'收起导航';if(t.firstElementChild)t.firstElementChild.textContent=collapsed?'›':'‹';}return;}if(t.dataset.view){setDrawer(t.dataset.view==='open');return;}run(async()=>{
 if(t.dataset.project){confirmedCandidates=[];await save();draft=await api('/api/sets-lab/projects/'+t.dataset.project);history.replaceState(null,'','#sets-lab/'+draft.id);return;}
 if(t.dataset.remove){draft.assetIds=draft.assetIds.filter(id=>id!==t.dataset.remove);await save();return;}
 if(t.dataset.style){const d=draft.styleDirections.find(d=>directionId(d)===t.dataset.style);if(!d)throw new Error('该方向已更新，请刷新');capture();draft.selectedStyleDirectionId=directionId(d);draft.selectedStyleDirection={...normalizeDirection(d),needsReview:false};await save();return;}
 if(t.dataset.refreshCopy){capture();const c=draft.cards.find(c=>c.id===t.dataset.refreshCopy);await save();draft=await api(endpoint()+'/refresh-copy','POST',{cardId:c.id,description:c.description,lockedCopy:c.lockedCopy});notice='文案已按当前确认资料检查，请逐字核对后重新锁定；主图需重新生成并确认。';return;}
 if(t.dataset.lock){capture();const c=draft.cards.find(c=>c.id===t.dataset.lock);c.lockedCopy??={headline:'',sellingLine:'',paramText:''};c.copyLocked=true;draft=await api(endpoint(),'PUT',draft);return;}
 if(t.dataset.confirm){draft=await api(endpoint()+'/confirm-image','POST',{jobId:t.dataset.confirm});return;}
 if(t.dataset.retry){await api('/api/jobs/'+t.dataset.retry+'/retry','POST',{});return;}
 if(t.dataset.review){await api('/api/jobs/'+t.dataset.review+'/visual-review','POST',{});return;}
 if(t.dataset.edit){const original=prompt('输入图片上要替换的原文字');if(!original)return;const replacement=prompt('输入替换后的文字（留空表示删除）');if(replacement===null)return;const quote=await api('/api/jobs/'+t.dataset.edit+'/edit-text/estimate');if(!confirm(`本次预计 ${quote.cost} 积分，是否提交？`))return;await api('/api/jobs/'+t.dataset.edit+'/edit-text','POST',{original,replacement,quotedCost:quote.cost,quotedModel:quote.model,quotedResolution:quote.resolution});return;}
 const a=t.dataset.action;
 if(a==='save-facts'){await saveFacts();return;}if(a==='new'){await save();await create();return;}if(a==='refresh')return;
 if(a==='sample'){if(!draft.assetIds.includes('sample-product'))draft.assetIds.push('sample-product');await save();return;}
 if(a==='export'){const blob=new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='sets-lab-plan.json';link.click();URL.revokeObjectURL(url);return;}
 await save();
 if(['analyze','visual','plan'].includes(a)){draft=await api(endpoint()+'/'+a,'POST',{});if(a==='analyze'){const merged=recognizedParameterConfirmation(draft);factsReview={projectId:draft.id,text:merged.text};notice='识别结果仅预填，请在确认事实中核对并保存；未保存内容不进入事实。';}}
 if(['mains','details'].includes(a)){const cards=draft.cards.filter(c=>c.selected&&c.outputKind===(a==='mains'?'main':'detail'));const cardIds=cards.map(c=>c.id),quote=await api(endpoint()+'/estimate','POST',{cardIds});notice=`预计 ${quote.expected} 积分 · 最近一批实际 ${quote.actual} 积分`;if(quote.expected&&!confirm(`本次 ${quote.imageCount} 张，预计 ${quote.expected} 积分。提交生成？`))return;await api(endpoint()+'/generate','POST',{cardIds});}
 },{action:t.dataset.action||''});});
// Stop lab form events reaching the original module's document delegates.
for(const type of ['click','input','change','submit','keydown'])root.addEventListener(type,e=>{if(workspaceActive)e.stopPropagation();});
export function suspendWorkspace(){closeOutputPicker();if(workspaceActive&&draft)capture();workspaceActive=false;}
function renderEmpty(){root.className='lab-app';root.innerHTML='<main class="lab-main"><h1>策略实验版</h1><p>暂无实验企划</p><button data-action="new">新建实验企划</button><a href="#sets">电商套图</a></main>';}
export async function mountWorkspace(){
 workspaceActive=true;
 const id=location.hash.split('/')[1];
 if(!state||id&&id!==draft?.id){await refresh();draft=state.projects.find(p=>p.kind==='setsLab'&&p.id===id)||state.projects.find(p=>p.kind==='setsLab');}
 if(!location.hash.startsWith('#sets-lab')){workspaceActive=false;return;}
 if(!draft){renderEmpty();return;}
 render();
}
// Refresh only result records while jobs are active; preserve unsaved form/card fields and drawer state.
let planningPollPending=false;
async function pollPlanningStatus(){
 if(!workspaceActive||!draft||busy||planningPollPending||draft.planningStatus!=='running')return;
 const projectId=draft.id;planningPollPending=true;
 try{
  const next=await api('/api/sets-lab/projects/'+projectId);
  if(!workspaceActive||busy||draft?.id!==projectId)return;
  const finished=next.planningStatus!=='running';draft=next;
  state.projects=state.projects.map(p=>p.id===projectId?next:p);
  if(finished){if(planningFeedback?.projectId===projectId)planningFeedback=null;notice='';noticeError=false;render();}
 }catch{}finally{planningPollPending=false;}
}
setInterval(pollPlanningStatus,3000);
setInterval(async()=>{if(!workspaceActive||!draft||busy||!state.jobs.some(j=>j.projectId===draft.id&&['queued','running'].includes(j.status)))return;try{const previous=state;
 const next=await api('/api/state','GET',undefined,previous.revision);
 if(next.unchanged||!workspaceActive||busy||previous!==state)return;
 state=next;const target=root.querySelector('#lab-results-content'),top=target.scrollTop;target.innerHTML=panel(6);target.scrollTop=top;}catch{}},4000);
