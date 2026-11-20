import {currentAccount} from '/auth.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=()=>({prompt:'',sourceId:'',referenceId:'',model:'',sizeMode:'source',ratio:'1:1',resolution:'1K',width:1024,height:1024,quantity:1});
let ctx,pending=false,uploading=false,requestId=null;
const get=()=>ctx.draft.anyedit??=defaults();
const asset=id=>ctx.state.assets.find(a=>a.id===id);
const options=(values,current)=>values.map(([v,l])=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(l)}</option>`).join('');
const templates=[['换背景','将背景替换为干净的浅灰色摄影棚背景，保持主体的外观、颜色、细节和位置，保留自然接触阴影。'],['换颜色','将主体的颜色改为米白色，保留原有材质纹理、结构、图案与标识，背景保持不变。'],['增减元素','移除画面中主体旁的装饰物，自然补全背景，保持主体外观和原有光影。'],['参考风格','参考第二张图的背景色调和光线，调整第一张原图的拍摄氛围，保留第一张图主体的结构、颜色、材质与标识。']];
function uploadSlot(key,title,optional=false){const a=asset(get()[key]);return `<section class="anyedit-image" data-anyedit-drop="${key}" tabindex="0" aria-label="${title}上传区"><div class="smart-param-label">${title} ${optional?'<small>选填 · 用于指定风格或元素</small>':'<b>*</b>'}</div>${a?`<div class="anyedit-preview"><button data-action="preview" data-id="${a.id}" aria-label="预览${title}"><img src="${a.url}" alt="${esc(a.name)}"></button><button data-anyedit-remove="${key}" aria-label="移除${title}">×</button><small>${esc(a.name)}</small></div>`:`<label class="smart-drop"><span>＋</span><strong>${optional?'添加参考图':'上传需要修改的原图'}</strong><small>JPG / PNG / WebP · ≤ 10MB</small><input type="file" data-anyedit-upload="${key}" accept="image/png,image/jpeg,image/webp" aria-label="上传${title}" ${uploading?'disabled':''}></label>`}<p class="anyedit-paste-note">点击上传、拖入或在此粘贴图片</p><div class="smart-upload-tools">${a&&key==='sourceId'?'<button data-anyedit-open-editor>编辑原图</button>':''}<button data-anyedit-library="${key}">从素材库选择</button>${a?`<label class="anyedit-replace">更换图片<input type="file" data-anyedit-upload="${key}" accept="image/png,image/jpeg,image/webp" aria-label="更换${title}"></label>`:''}</div></section>`;}
function active(){return ctx.state.jobs.some(j=>j.projectId===ctx.draft.id&&['queued','running'].includes(j.status));}
function workbench(context){
 ctx=context;const p=ctx.draft,s=get();if(!resolutions(s).includes(s.resolution)){s.resolution=resolutions(s)[0];ctx.markDirty();}const models=[...new Set([ctx.state.settings.imageModel,...ctx.state.config.imageModels||[],s.model].filter(Boolean))];
 return `<div class="smart-workspace anyedit-workspace"><section class="smart-form" aria-label="万能改图参数"><div class="smart-form-scroll">
 <header class="anyedit-heading"><div><h2>万能改图</h2><p>上传原图，用文字说明你想修改的部分。</p></div><button data-anyedit-reset title="清空原图、参考图与修改要求">重置</button></header>
 ${uploadSlot('sourceId','待编辑的原图')}
 <div class="smart-param-label"><label for="anyedit-prompt">改图需求 / 指令 <b>*</b></label><small data-anyedit-counter>${s.prompt.length} / 2000</small></div>
 <textarea id="anyedit-prompt" maxlength="2000" rows="5" placeholder="说清修改什么、改成什么，以及哪些细节需要保留。例如：把背景改成浅灰色，保留商品颜色、结构和文字。">${esc(s.prompt)}</textarea>
 <div class="anyedit-shortcuts">${templates.map(([n],i)=>`<button data-anyedit-template="${i}">${n}</button>`).join('')}</div>
 <div class="smart-prompt-tools"><button data-anyedit-polish ${pending?'disabled':''}>AI 润色</button><button data-anyedit-tools>提示词工具</button><button data-anyedit-save-template>保存模板</button><button data-anyedit-clear>清空</button></div>
 <div class="smart-params"><label>图片模型<select data-anyedit-setting="model" aria-label="万能改图图片模型"><option value="">跟随模型设置${ctx.state.settings.imageModel?' · '+esc(ctx.imageModelLabel(ctx.state.settings.imageModel)):''}</option>${options(models.map(m=>[m,ctx.imageModelLabel(m)]),s.model)}</select></label><p class="smart-note">${models.length?'使用本地已配置的模型，实际编辑能力与输出规格取决于图片服务。':'尚未配置图片模型，可先体验本地演示。'}</p></div>
 ${uploadSlot('referenceId','参考图',true)}
 <section class="anyedit-output"><div class="smart-param-label">尺寸与分辨率 <button data-anyedit-size-library>尺寸库 ↗</button></div>
 <div class="smart-segment">${[['source','原图比例'],['ratio','指定比例'],['custom','自定义']].map(([v,l])=>`<button data-anyedit-size="${v}" aria-pressed="${s.sizeMode===v}">${l}</button>`).join('')}</div>
 ${s.sizeMode==='ratio'?`<label class="smart-label">图片比例<select data-anyedit-setting="ratio" aria-label="图片比例">${options(['1:1','3:4','4:3','2:3','3:2','4:5','9:16','16:9'].map(v=>[v,v]),s.ratio)}</select></label>`:s.sizeMode==='custom'?`<div class="smart-two">${[['width','宽度'],['height','高度']].map(([k,n])=>`<label class="smart-label">${n} / px<input type="number" data-anyedit-setting="${k}" min="256" max="4096" step="8" value="${s[k]}" aria-label="${n}"></label>`).join('')}</div>`:('<p class="smart-note">'+(s.sourceId?'按原图宽高比输出，长边跟随分辨率。':'上传原图后将读取图片宽高比。')+'</p>')}
 <div class="smart-two"><label class="smart-label">分辨率<select data-anyedit-setting="resolution" aria-label="分辨率" ${s.sizeMode==='custom'?'disabled':''}>${options(resolutions(s).map(v=>[v,v]),s.resolution)}</select></label><label class="smart-label">出图数量<select data-anyedit-setting="quantity" aria-label="出图数量">${options([['1','1 张'],['2','2 张']],String(s.quantity))}</select></label></div>
 <p class="smart-note anyedit-size-summary">${s.sizeMode==='custom'?s.width+' × '+s.height+' px · 按自定义尺寸输出':s.sizeMode==='ratio'?computedSize(s)+' px · '+s.ratio:'原图比例 · '+s.resolution}</p></section>
 <label class="smart-label">执行模式<select data-anyedit-mode aria-label="执行模式">${options([['demo','本地演示 · 不调用模型'],['live','真实生成 · 使用已连接模型']],p.mode)}</select></label><p class="smart-note">${p.mode==='demo'?'演示仅生成带标识的原图排版，用于体验任务流程。':ctx.state.settings.imageReady?'原图与参考图将发送至已配置服务，费用按当前模型计费。':'图片服务尚未就绪，请先完成模型配置。'}</p></div>
 <footer class="smart-submit"><div><span>${s.quantity} 张 · ${s.sizeMode==='custom'?s.width+' × '+s.height+' px':s.resolution}</span><span>${p.mode==='demo'?'演示不扣费':'按模型服务计费'}</span></div><button class="primary" data-anyedit-generate ${pending||uploading||active()?'disabled':''}>${pending?'正在提交…':active()?'任务正在生成':'开始改图'} ↗</button><p class="smart-error" role="alert"></p></footer></section>
 <section class="smart-results">${ctx.resultsHeader(p,{planning:false})}<div class="smart-results-scroll"><div data-gallery-content>${ctx.galleryContent()}</div></div></section></div>`;
}
function computedSize(s){const [w,h]=s.ratio.split(':').map(Number),edge={'1K':1024,'2K':2048,'4K':4096}[s.resolution];return [w,h].map(n=>Math.max(256,Math.round(edge*n/Math.max(w,h)/8)*8)).join(' × ');}

function mark(){requestId=null;ctx.markDirty();}
function syncAssets(){ctx.draft.assetIds=[get().sourceId,get().referenceId].filter(Boolean);}
function report(e){const el=document.querySelector('.anyedit-workspace .smart-error');if(el)el.textContent=e.message;ctx.toast(e.message);}
async function setAsset(key,id){if(id&&get()[key==='sourceId'?'referenceId':'sourceId']===id)throw Error('参考图不能与原图相同。');get()[key]=id;syncAssets();mark();await ctx.save();ctx.render();}
async function upload(key,files){if(uploading)return;if(files.length!==1)throw Error('每个位置请选择一张图片。');const file=files[0];if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('仅支持 JPG、PNG、WebP，每张不超过 10MB。');uploading=true;try{const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});const a=await ctx.api('/api/assets','POST',{name:file.name,data});if(!asset(a.id))ctx.state.assets.unshift(a);await setAsset(key,a.id);}finally{uploading=false;ctx.render();}}
async function generate(){if(pending||uploading||active())return;const s=get();if(!s.sourceId)throw Error('请先上传需要修改的原图。');if(!s.prompt.trim())throw Error('请填写修改要求。');pending=true;ctx.render();try{if(s.sizeMode==='source'){const image=new Image();image.src=asset(s.sourceId).url;await image.decode();const edge={'1K':1024,'2K':2048,'4K':4096}[s.resolution],max=Math.max(image.naturalWidth,image.naturalHeight);s.width=Math.max(256,Math.round(edge*image.naturalWidth/max/8)*8);s.height=Math.max(256,Math.round(edge*image.naturalHeight/max/8)*8);}ctx.markDirty();await ctx.save();requestId??=crypto.randomUUID();await ctx.api(`/api/projects/${ctx.draft.id}/anyedit-generate`,'POST',{updatedAt:ctx.draft.updatedAt,requestId});requestId=null;await ctx.refresh();ctx.setGallerySource(ctx.draft.mode==='demo'?'examples':'results');ctx.toast('改图任务已加入队列');}finally{pending=false;ctx.render();}}
function library(key){ctx.modal(`<section class="smart-library"><h2>选择${key==='sourceId'?'原图':'参考图'}</h2><div>${ctx.state.assets.filter(a=>!a.deleted&&['image/png','image/jpeg','image/webp'].includes(a.mime)).map(a=>`<button data-anyedit-pick="${a.id}" data-slot="${key}"><img src="${a.url}" alt="${esc(a.name)}"><span>${esc(a.name)}</span></button>`).join('')||'<p>暂无可用图片，请先上传。</p>'}</div></section>`);}
document.addEventListener('input',e=>{if(ctx?.draft?.kind!=='anyedit'||e.target.id!=='anyedit-prompt')return;get().prompt=e.target.value;mark();document.querySelector('[data-anyedit-counter]').textContent=e.target.value.length+' / 2000';});
document.addEventListener('change',async e=>{if(ctx?.draft?.kind!=='anyedit')return;const el=e.target;try{if(el.hasAttribute('data-anyedit-upload'))await ctx.withBusy(()=>upload(el.dataset.anyeditUpload,el.files));else if(el.hasAttribute('data-anyedit-setting')){const k=el.dataset.anyeditSetting;get()[k]=['width','height','quantity'].includes(k)?Number(el.value):el.value;mark();await ctx.save();ctx.render();}else if(el.hasAttribute('data-anyedit-mode')){ctx.draft.mode=el.value;mark();ctx.render();}}catch(e){report(e);}});
document.addEventListener('click',async e=>{if(ctx?.draft?.kind!=='anyedit')return;const b=e.target.closest('button');if(!b)return;try{
 if(b.hasAttribute('data-anyedit-generate'))await ctx.withBusy(generate);
 else if(b.hasAttribute('data-anyedit-size')){get().sizeMode=b.dataset.anyeditSize;mark();ctx.render();}
 else if(b.hasAttribute('data-anyedit-remove'))await setAsset(b.dataset.anyeditRemove,'');
 else if(b.hasAttribute('data-anyedit-library'))library(b.dataset.anyeditLibrary);
 else if(b.hasAttribute('data-anyedit-pick')){await setAsset(b.dataset.slot,b.dataset.anyeditPick);document.querySelector('#dialog').close();}
 else if(b.hasAttribute('data-anyedit-template')){get().prompt=templates[Number(b.dataset.anyeditTemplate)][1];mark();ctx.render();}
 else if(b.hasAttribute('data-anyedit-clear')){get().prompt='';mark();ctx.render();}
 else if(b.hasAttribute('data-anyedit-polish')){if(pending)return;if(!get().prompt.trim())throw Error('请先填写修改要求。');pending=true;b.disabled=true;try{await ctx.save();const r=await ctx.api(`/api/projects/${ctx.draft.id}/anyedit-polish`,'POST',{});ctx.modal(`<section class="smart-polish"><h2>润色修改要求</h2><textarea id="anyedit-polished" maxlength="2000" rows="7">${esc(r.prompt)}</textarea><button class="primary" data-anyedit-accept>采用此指令</button></section>`);}finally{pending=false;b.disabled=false;}}
 else if(b.hasAttribute('data-anyedit-accept')){get().prompt=document.querySelector('#anyedit-polished').value;mark();document.querySelector('#dialog').close();ctx.render();}
 }catch(e){report(e);}});
for(const type of ['dragover','drop','paste'])document.addEventListener(type,e=>{if(ctx?.draft?.kind!=='anyedit')return;const zone=e.target.closest('[data-anyedit-drop]');if(!zone)return;const files=type==='paste'?e.clipboardData.files:e.dataTransfer?.files;if(type==='dragover'){e.preventDefault();return;}if(!files?.length)return;e.preventDefault();ctx.withBusy(()=>upload(zone.dataset.anyeditDrop,files)).catch(report);});
function refresh(){if(ctx?.draft?.kind!=='anyedit')return;const el=document.querySelector('.anyedit-workspace [data-gallery-content]');if(el)el.innerHTML=ctx.galleryContent();const button=document.querySelector('[data-anyedit-generate]');if(button){button.disabled=pending||uploading||active();button.textContent=active()?'任务正在生成':'开始改图 ↗';}}
globalThis.ShelfieAnyedit={workbench,refresh};

const sizePresets=[['商品方图',1200,1200],['商品竖图',1200,1600],['详情页分屏',750,1000],['社媒封面',1080,1440],['横版封面',1920,1080],['手机竖屏',1080,1920]];
const moreTemplates=[...templates,['替换文字','将原图中的「原文字」替换为「新文字」，保持原来的字体风格、位置、透视和背景，其余内容不变。'],['修复细节','修复原图中的模糊和噪点，保留商品的真实纹理、结构、颜色与文字，不补画未知细节。']];
let toolTab='system',toolQuery='',decorationQueued=false;
const current=()=>ctx?.draft?.kind==='anyedit'&&document.querySelector('.anyedit-workspace');
const storageKey=()=>`shelfie:anyedit:templates:${currentAccount()?.id||'local'}`;
function savedTemplates(){try{const list=JSON.parse(localStorage.getItem(storageKey())||'[]');return Array.isArray(list)?list.filter(t=>t&&typeof t.id==='string'&&typeof t.name==='string'&&typeof t.prompt==='string'&&t.prompt.length<=2000).slice(0,50):[];}catch{return [];}}
function storeTemplates(list){try{localStorage.setItem(storageKey(),JSON.stringify(list));}catch{throw Error('浏览器无法保存模板，请检查本地存储空间。');}}
function tools(){
 const list=toolTab==='mine'?savedTemplates():moreTemplates.map(([name,prompt],i)=>({id:String(i),name,prompt}));
 const filtered=list.filter(t=>(t.name+' '+t.prompt).includes(toolQuery));
 ctx.modal(`<section class="anyedit-tools"><header><div><h2>提示词工具</h2><p>选择模板后先编辑，确认后再生成图片。</p></div></header><div class="smart-segment" role="group" aria-label="提示词分类"><button data-anyedit-tool-tab="system" aria-pressed="${toolTab==='system'}">常用改图指令</button><button data-anyedit-tool-tab="mine" aria-pressed="${toolTab==='mine'}">我的模板 · ${savedTemplates().length}</button></div><label class="anyedit-template-search">搜索模板<input data-anyedit-template-query value="${esc(toolQuery)}" placeholder="搜索名称或指令" aria-label="搜索提示词模板"></label><div class="anyedit-template-list">${filtered.map(t=>`<article><h3>${esc(t.name)}</h3><p>${esc(t.prompt)}</p><div><button class="outline" data-anyedit-tool-use="${esc(t.id)}">使用并编辑</button>${toolTab==='mine'?`<button data-anyedit-template-delete="${esc(t.id)}">删除模板</button>`:''}</div></article>`).join('')||'<p class="smart-note">暂无模板。填写修改要求后，点击“保存模板”。</p>'}</div><footer><span>自存模板保存在当前浏览器、当前账号下。</span><button class="outline" data-action="close-dialog">关闭</button></footer></section>`);
}
function saveTemplate(){
 const prompt=get().prompt.trim();if(!prompt)throw Error('请先填写要保存的修改要求。');
 ctx.modal(`<section class="anyedit-save-template"><h2>保存为我的模板</h2><label>模板名称<input id="anyedit-template-name" maxlength="40" value="${esc(prompt.slice(0,16))}" placeholder="例如：保留商品换背景"></label><label>修改指令<textarea id="anyedit-template-content" maxlength="2000" rows="6">${esc(prompt)}</textarea></label><p class="smart-note">仅保存指令，不保存图片；最多 50 个模板。</p><button class="primary" data-anyedit-template-confirm>保存模板</button><p class="smart-error" role="alert"></p></section>`);
}
function sizes(){ctx.modal(`<section class="smart-size-library anyedit-size-library"><h2>常用尺寸</h2><p>选择后使用指定像素尺寸，可继续修改宽高。</p><div>${sizePresets.map(([name,w,h],i)=>`<button data-anyedit-preset="${i}"><span style="aspect-ratio:${w}/${h}"></span><strong>${name}</strong><small>${w} × ${h} px</small></button>`).join('')}</div></section>`);}
async function openEditor(){
 const s=structuredClone(get());if(!s.sourceId)throw Error('请先上传原图。');
 await ctx.save();await ctx.newProject('aiediting');
 Object.assign(ctx.draft.aiediting,{sourceId:s.sourceId,prompt:s.prompt,tool:'upscale',referenceId:'',model:s.model});
 ctx.draft.assetIds=[s.sourceId];ctx.markDirty();await ctx.save();ctx.render();document.querySelector('[data-edit-tool="crop"]')?.click();ctx.toast('原图已带入编辑器；保存后可从素材库选回万能改图。');
}
function compare(id){
 const j=ctx.state.jobs.find(j=>j.id===id),before=asset(j?.task?.sourceId),after=asset(j?.resultId);
 if(!before||!after)throw Error('原图或结果已不可用。');
 ctx.modal(`<section class="anyedit-compare"><h2>改图前后对比</h2>${j.mode==='demo'?'<p class="smart-note">这是本地演示排版，不代表 AI 改图效果。</p>':''}<div class="anyedit-comparison"><figure><figcaption>原图</figcaption><img src="${esc(before.url)}" alt="修改前原图"></figure><figure><figcaption>${j.mode==='demo'?'演示排版':'改图结果'}</figcaption><img src="${esc(after.url)}" alt="修改后结果"></figure></div><p class="anyedit-snapshot-prompt">${esc(j.task.prompt||'')}</p><footer><a class="outline" href="${esc(after.url)}?download" download>下载结果</a>${['image/png','image/jpeg','image/webp'].includes(after.mime)?`<button class="primary" data-anyedit-continue="${esc(j.id)}">以结果继续改图</button>`:''}<button class="outline" data-action="close-dialog">关闭</button></footer></section>`);
}
async function continueResult(id){
 if(active()||pending||uploading)throw Error('请等待当前任务完成。');
 const j=ctx.state.jobs.find(j=>j.id===id),a=asset(j?.resultId);if(!a||!['image/png','image/jpeg','image/webp'].includes(a.mime))throw Error('请选择已完成的 JPG、PNG 或 WebP 改图结果。');
 const params={...defaults(),...j.task,sourceId:a.id,referenceId:'',prompt:''};
 await ctx.newProject('anyedit');Object.assign(get(),params);syncAssets();mark();await ctx.save();
 document.querySelector('#dialog')?.close();ctx.render();document.querySelector('#anyedit-prompt')?.focus();ctx.toast('结果已作为新原图，请填写下一步修改要求。');
}
function decorateResults(){
 if(!current())return;const root=document.querySelector('.anyedit-workspace [data-gallery-content]');if(!root)return;
 for(const tile of root.querySelectorAll('.batch-image-tile:not([data-anyedit-decorated])')){
  tile.dataset.anyeditDecorated='true';const preview=tile.querySelector('[data-action="preview"]'),j=ctx.state.jobs.find(j=>j.anyedit&&j.resultId===preview?.dataset.id);if(!j)continue;
  const original=asset(j.task?.sourceId);if(!original)continue;
  const overlay=document.createElement('button');overlay.className='anyedit-original-peek';overlay.dataset.anyeditCompare=j.id;overlay.title='查看原图与结果对比';overlay.setAttribute('aria-label','查看改图前后对比');overlay.innerHTML=`<img src="${esc(original.url)}" alt=""><span>原图</span>`;
  tile.querySelector('.batch-image-frame')?.append(overlay);
  const action=document.createElement('button');action.className='text-button';action.dataset.anyeditCompare=j.id;action.textContent='前后对比';tile.querySelector('.batch-image-actions')?.prepend(action);
  if(['image/png','image/jpeg','image/webp'].includes(asset(j.resultId)?.mime)){const next=document.createElement('button');next.className='text-button';next.dataset.anyeditContinue=j.id;next.textContent='继续改图';tile.querySelector('.batch-image-actions')?.append(next);}
 }
 for(const panel of root.querySelectorAll('.compact-batch:not([data-anyedit-snapshot])')){
  panel.dataset.anyeditSnapshot='true';const id=panel.querySelector('[data-action="restore-batch"]')?.dataset.id,b=ctx.state.batches.find(b=>b.id===id),s=b?.snapshot?.anyedit;
  if(!s)continue;const details=document.createElement('details');details.className='anyedit-batch-snapshot';
  details.innerHTML=`<summary>修改要求与生成参数</summary><p>${esc(s.prompt)}</p><small>${esc(ctx.imageModelLabel(s.model||ctx.state.jobs.find(j=>j.batchId===id)?.model||'跟随模型设置'))} · ${esc(s.sizeMode==='custom'?s.width+' × '+s.height+' px':s.sizeMode==='source'?'原图比例 · '+s.resolution:s.ratio+' · '+s.resolution)} · ${s.quantity} 张${s.referenceId?' · 含参考图':''}</small>`;
  panel.querySelector('.compact-batch-header')?.after(details);
 }
}
new MutationObserver(()=>{if(!current()||decorationQueued)return;decorationQueued=true;queueMicrotask(()=>{decorationQueued=false;decorateResults();});}).observe(document.querySelector('#app'),{childList:true,subtree:true});
document.addEventListener('click',async e=>{
 if(!current())return;const b=e.target.closest('button');if(!b)return;
 try{
  if(b.hasAttribute('data-anyedit-tools')){toolTab='system';toolQuery='';tools();}
  else if(b.hasAttribute('data-anyedit-tool-tab')){toolTab=b.dataset.anyeditToolTab;toolQuery='';tools();}
  else if(b.hasAttribute('data-anyedit-save-template'))saveTemplate();
  else if(b.hasAttribute('data-anyedit-template-confirm')){
   const name=document.querySelector('#anyedit-template-name').value.trim(),prompt=document.querySelector('#anyedit-template-content').value.trim();if(!name||!prompt)throw Error('请填写模板名称和修改指令。');
   const list=savedTemplates();if(list.length>=50)throw Error('已保存 50 个模板，请先删除不需要的模板。');storeTemplates([{id:crypto.randomUUID(),name:name.slice(0,40),prompt:prompt.slice(0,2000)},...list]);document.querySelector('#dialog').close();ctx.toast('模板已保存，可在提示词工具中使用。');
  }else if(b.hasAttribute('data-anyedit-template-delete')){storeTemplates(savedTemplates().filter(t=>t.id!==b.dataset.anyeditTemplateDelete));tools();}
  else if(b.hasAttribute('data-anyedit-tool-use')){const t=toolTab==='mine'?savedTemplates().find(t=>t.id===b.dataset.anyeditToolUse):{prompt:moreTemplates[Number(b.dataset.anyeditToolUse)]?.[1]};if(!t?.prompt)throw Error('模板已不可用。');get().prompt=t.prompt;mark();await ctx.save();document.querySelector('#dialog').close();ctx.render();document.querySelector('#anyedit-prompt').focus();}
  else if(b.hasAttribute('data-anyedit-size-library'))sizes();
  else if(b.hasAttribute('data-anyedit-preset')){const [,width,height]=sizePresets[Number(b.dataset.anyeditPreset)];Object.assign(get(),{sizeMode:'custom',width,height});mark();await ctx.save();document.querySelector('#dialog').close();ctx.render();}
  else if(b.hasAttribute('data-anyedit-open-editor'))await ctx.withBusy(openEditor);
  else if(b.hasAttribute('data-anyedit-compare'))compare(b.dataset.anyeditCompare);
  else if(b.hasAttribute('data-anyedit-continue'))await ctx.withBusy(()=>continueResult(b.dataset.anyeditContinue));
  else if(b.hasAttribute('data-anyedit-reset')){if(active()||pending||uploading)throw Error('请等待当前任务完成。');Object.assign(get(),{sourceId:'',referenceId:'',prompt:''});syncAssets();mark();await ctx.save();ctx.render();ctx.toast('已清空图片与指令，出图参数和历史作品已保留。');}
 }catch(e){const el=document.querySelector('dialog[open] .smart-error');if(el)el.textContent=e.message;report(e);}
});
document.addEventListener('input',e=>{if(!current()||!e.target.hasAttribute('data-anyedit-template-query'))return;toolQuery=e.target.value;for(const article of document.querySelectorAll('.anyedit-template-list article'))article.hidden=!article.textContent.includes(toolQuery);});

function resolutions(s){const model=s.model||ctx.state.settings.imageModel||'';return ctx.state.config.anyeditModelCapabilities?.[model]?.resolutions||['1K','2K','4K'];}
