import {highlightOptions} from './highlights.js';
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=()=>({sourceIds:[],uploadMode:'single',model:'',sizeMode:'ratio',ratio:'1:1',resolution:'1K',width:1024,height:1024,quantity:1,sourceSizes:{}});
const presets=[['商品方图',1200,1200],['商品竖图',1200,1600],['详情分屏',750,1000],['社媒封面',1080,1440],['横版封面',1920,1080],['手机竖屏',1080,1920]];
let ctx,pending=false,uploading=false,requestId=null;
const highlights=()=>ctx?.draft?.kind==='highlights';
const hasOptions=()=>highlights()||ctx?.draft?.kind==='closeup';
const toolName=()=>highlights()?'卖点图':hasOptions()?'细节特写图':'白底图';
const maxSources=()=>hasOptions()?24:15;
const styles=['单细节展示','多细节拼接展示','细节 + 功能关联','细节 + 材质对比','细节 + 使用痕迹'];
const categories='服装 T恤 背包 鞋子 小家电 电视 沙发 吊灯 化妆品 香水 水果 饮料 汽车 集装箱 蓝牙耳机 手机 行李箱 文具 机械设备 项链 玩具 瑜伽服 健身器材 笔记本电脑 手办 玻璃杯'.split(' ');
function extraFields(s){
 const ref=asset(s.referenceId);
 const field=(key,label,items)=>`<label>${label}<input data-detail="${key}" list="detail-${key}" maxlength="${key==='sellingPoints'?500:80}" value="${E(s[key])}" placeholder="选择或直接输入"><datalist id="detail-${key}">${choices(items,'')}</datalist></label>`;
 const presets=highlights()?highlightOptions.map(([key,label,items])=>field(key,label,items.split(' '))):[];
 const rows=presets.map((item,i)=>i%2?'':'<div>'+item+(presets[i+1]||'')+'</div>').join('');
 const tips=highlights()?['主卖点放大，辅助卖点用短句列出','用细线连接标注与对应部位','背景留白，突出商品轮廓']:['微距拍摄，焦点落在边缘收口处','柔和侧光，凸显表面纹理','浅景深，背景自然虚化'];
 return `<section class="whitebg-upload detail-reference" tabindex="0" aria-label="参考图上传区">
 <div class="smart-param-label">参考图片（可选）</div>
 ${ref?`<div class="whitebg-refs"><div><button data-action="preview" data-id="${ref.id}"><img src="${E(ref.url)}" alt="参考图"></button><button data-wb="clear-reference" aria-label="移除参考图">×</button></div></div>`:
 '<div class="sets-upload-tile whitebg-upload-tile"><label class="sets-upload-local">本地上传<input type="file" data-wb-upload accept="image/png,image/jpeg,image/webp" aria-label="上传参考图"></label><button type="button" class="sets-upload-library" data-wb="reference-library">素材库</button><small>或拖入文件 · 支持粘贴</small></div>'}
 <small>仅参考构图、光线与色调，批量时共用。</small></section>
 <section class="detail-options">
 <div><strong>预置选项</strong><button data-wb="fill" title="批量时根据第一张商品图填写${highlights()?'，只补全空白项':''}" ${!s.sourceIds.length||pending?'disabled':''}>AI 帮填${s.sourceIds.length>1?'（首图）':''}</button></div>
 ${highlights()?rows:`<div>${field('productType','产品类型',categories)}${field('display','展示形式',styles)}</div>`}
 <div><label for="detail-prompt">细节补充（可选）</label><small data-detail-count>${s.prompt.length}/2000</small></div>
 <textarea id="detail-prompt" data-detail="prompt" rows="3" maxlength="2000" placeholder="${highlights()?'例如，主标题放在左上角，用两条细线标注杯盖和防滑杯底':'例如，放大杯口边缘，用柔和侧光突出玻璃的通透感'}">${E(s.prompt)}</textarea>
 <div><select aria-label="提示词工具" data-detail-tool><option value="">提示词工具</option>${choices(tips,'')}</select><button data-wb="polish" ${pending?'disabled':''}>AI 润色</button></div>
 </section>`;
}
async function assist(action){
 if(pending||uploading)return;
 const id=ctx.draft.id,s=get();
 if(!s.sourceIds.length)throw Error('请先上传商品图。');
 if(action==='polish'&&!s.prompt.trim())throw Error('请先填写细节补充。');
 pending=true;
 const before=JSON.stringify(s);
 try{
  await ctx.save();
  const value=await ctx.api('/api/projects/'+id+'/'+ctx.draft.kind+'-'+action,'POST',{});
  if(ctx.draft.id!==id||JSON.stringify(get())!==before)throw Error('参数已更新，请重新尝试。');
  if(highlights()&&action==='fill'){
   for(const [key] of highlightOptions)if(!get()[key]?.trim())get()[key]=value[key];
  }else Object.assign(get(),value);
  mark();await ctx.save();
 }finally{pending=false;ctx.render();}
}
document.addEventListener('input',e=>{
 if(!current()||!hasOptions()||!e.target.matches('[data-detail]'))return;
 get()[e.target.dataset.detail]=e.target.value;
 document.querySelector('[data-detail-count]').textContent=get().prompt.length+'/2000';
 mark();
});
async function setReference(id){
 if(get().sourceIds.includes(id))throw Error('请使用不同的参考图。');
 get().referenceId=id;
 await setSources(get().sourceIds);
}

const get=()=>hasOptions()?(ctx.draft[ctx.draft.kind]??={...defaults(),referenceId:"",display:"",productType:"",prompt:""}):(ctx.draft.whitebg??=defaults());
const asset=id=>ctx.state.assets.find(a=>a.id===id&&!a.deleted);
const active=()=>ctx.state.jobs.some(j=>j.projectId===ctx.draft.id&&['queued','running'].includes(j.status));
const current=()=>['whitebg','closeup','highlights'].includes(ctx?.draft?.kind)&&document.querySelector('.whitebg-workspace');
const choices=(values,value)=>values.map(v=>`<option value="${E(v)}" ${String(value)===String(v)?'selected':''}>${E(v)}</option>`).join('');
function mark(){requestId=null;ctx.markDirty();}
function error(e){const el=document.querySelector('.whitebg-workspace .smart-error');if(el)el.textContent=e.message;ctx.toast(e.message);}
function resolutions(){return ctx.state.config.anyeditModelCapabilities?.[get().model||ctx.state.settings.imageModel]?.resolutions||['1K','2K','4K'];}

const whitebgRatios=['1:1','3:4','4:5','9:16','2:3','16:9','4:3','3:2'];
let sizeCategory='电商',sizeLinked=false;
const sizeTemplates=[
 ['商品主图',1200,1200,'电商'],['白底活动图',800,800,'电商'],['详情页分屏图',750,1000,'电商'],
 ['主图视频封面',1200,1600,'电商'],['Amazon 主图',1600,1600,'电商'],['A+ 标准模块图',970,600,'电商'],['A+ 高级模块图',1464,600,'电商'],
 ['社媒方图',1080,1080,'社媒'],['社媒竖版',1080,1440,'社媒'],['竖屏封面',1080,1920,'社媒'],
 ['网站横幅',1920,600,'网站'],['网站封面',1920,1080,'网站'],['方形广告',1200,1200,'广告'],['横版广告',1200,628,'广告'],['A4 · 150 dpi',1240,1754,'印刷']
];
function sizeFavorites(){try{const v=JSON.parse(localStorage.getItem('whitebg-size-favorites')||'[]');return Array.isArray(v)?v.filter(x=>Array.isArray(x)&&Number.isInteger(x[1])&&Number.isInteger(x[2])&&x[1]>=256&&x[1]<=4096&&x[2]>=256&&x[2]<=4096):[];}catch{return [];}}
const sizeKey=row=>row[1]+'x'+row[2];
function toggleSizeFavorite(row){const rows=sizeFavorites(),key=sizeKey(row),index=rows.findIndex(x=>sizeKey(x)===key);if(index<0)rows.push(row);else rows.splice(index,1);try{localStorage.setItem('whitebg-size-favorites',JSON.stringify(rows));}catch{ctx.toast('无法保存收藏，请检查浏览器存储权限。');}}
function customSizeControls(){
 const s=get(),favorites=sizeFavorites(),saved=favorites.some(row=>sizeKey(row)===s.width+'x'+s.height);
 const rows=sizeCategory==='收藏'?favorites:sizeTemplates.filter(row=>sizeCategory==='全部'||row[3]===sizeCategory);
 return `<div class="whitebg-custom-controls"><h3>尺寸</h3><div class="whitebg-dimensions">
 <label><span>W</span><input type="number" data-wb-setting="width" aria-label="宽度" min="256" max="4096" value="${s.width}"></label>
 <button type="button" data-wb="size-link" aria-label="锁定宽高比例" aria-pressed="${sizeLinked}" title="锁定宽高比例">${sizeLinked?'🔗':'↔'}</button>
 <label><span>H</span><input type="number" data-wb-setting="height" aria-label="高度" min="256" max="4096" value="${s.height}"></label><span>PX</span>
 <button type="button" data-wb="size-favorite-current" aria-label="收藏当前尺寸" aria-pressed="${saved}">${saved?'★':'☆'}</button></div>
 <div class="whitebg-size-categories" role="group" aria-label="尺寸分类">${['收藏','全部','电商','社媒','网站','广告','印刷'].map(category=>`<button type="button" data-wb="size-category" data-value="${category}" aria-pressed="${sizeCategory===category}">${category}</button>`).join('')}</div>
 <div class="whitebg-size-templates">${rows.map(row=>`<div><button type="button" data-wb="size-template" data-width="${row[1]}" data-height="${row[2]}" aria-label="${E(row[0])} ${row[1]}×${row[2]}"><strong>${E(row[0])}</strong><span>${row[1]}×${row[2]}</span></button><button type="button" data-wb="size-favorite" data-name="${E(row[0])}" data-width="${row[1]}" data-height="${row[2]}" aria-label="收藏${E(row[0])}" aria-pressed="${favorites.some(x=>sizeKey(x)===sizeKey(row))}">${favorites.some(x=>sizeKey(x)===sizeKey(row))?'★':'☆'}</button></div>`).join('')||'<p>暂无收藏，可点击尺寸旁的星号添加。</p>'}</div></div>`;
}

function sizePicker(){
 const s=get(),label=s.sizeMode==='source'?'原图比例':s.sizeMode==='custom'?s.width+' × '+s.height:s.ratio;
 const items=[...whitebgRatios.map(r=>({value:r,label:r})),{value:'custom',label:'自定义'},{value:'source',label:'原图比例'}];
 return '<div class="whitebg-size-row"><span class="whitebg-required-label"><b aria-hidden="true">*</b> 出图尺寸</span><button type="button" class="whitebg-size-trigger" data-wb="size-picker" aria-haspopup="dialog" aria-controls="whitebg-size-panel" aria-expanded="false">'+E(label)+(s.sizeMode==='custom'?'':' · '+E(s.resolution))+'<span class="whitebg-select-arrow" aria-hidden="true">▼</span></button></div>'+
 '<div id="whitebg-size-panel" class="whitebg-size-panel" popover role="dialog" aria-label="选择出图尺寸"><h3>画面比例</h3><div class="whitebg-ratio-grid" role="group" aria-label="画面比例">'+items.map(item=>{
  const selected=item.value===s.sizeMode||(s.sizeMode==='ratio'&&item.value===s.ratio);
  const ratio=item.value.includes(':')?item.value.split(':').map(Number):null;
  const icon=ratio?'<i class="whitebg-ratio-icon" style="width:'+Math.round(18*ratio[0]/Math.max(...ratio))+'px;height:'+Math.round(18*ratio[1]/Math.max(...ratio))+'px"></i>':'<span class="whitebg-size-symbol" aria-hidden="true">'+(item.value==='custom'?'⚙':'▧')+'</span>';
  return '<button type="button" data-wb="pick-size" data-value="'+item.value+'" aria-pressed="'+selected+'">'+icon+'<span>'+item.label+'</span></button>';
 }).join('')+'</div>'+
 (s.sizeMode==='custom'?customSizeControls():
 '<h3>分辨率</h3><div class="whitebg-resolution-grid" role="group" aria-label="分辨率">'+resolutions().map(r=>'<button type="button" data-wb="pick-resolution" data-value="'+E(r)+'" aria-pressed="'+(s.resolution===r)+'">'+E(r)+'</button>').join('')+'</div>')+'<button type="button" class="outline whitebg-size-done" data-wb="size-done">完成</button></div>';
}
function openSizePicker(){
 const panel=document.querySelector('#whitebg-size-panel'),trigger=document.querySelector('.whitebg-size-trigger');
 if(!panel||!trigger)return;
 panel.showPopover();
 const rect=trigger.getBoundingClientRect(),width=Math.min(400,innerWidth-24);
 panel.style.width=width+'px';
 panel.style.left=Math.max(12,Math.min(rect.right+12,innerWidth-width-12))+'px';
 panel.style.top=Math.max(12,Math.min(rect.top,innerHeight-panel.getBoundingClientRect().height-12))+'px';
 trigger.setAttribute('aria-expanded','true');
 panel.addEventListener('toggle',()=>trigger.setAttribute('aria-expanded',String(panel.matches(':popover-open'))));
}

function workbench(context){
 ctx=context;const p=ctx.draft,s=get(),batch=s.uploadMode==='batch',max=4,limit=batch?maxSources():1,refs=s.sourceIds.map(asset).filter(Boolean),models=[...new Set([ctx.state.settings.imageModel,...ctx.state.config.imageModels||[],s.model].filter(Boolean))];
 if(!s.model&&models.length){s.model=models[0];ctx.markDirty();}
 if(p.mode!=='live'){p.mode='live';ctx.markDirty();}
 if(!resolutions().includes(s.resolution)){s.resolution=resolutions()[0];ctx.markDirty();}
 return `<div class="smart-workspace whitebg-workspace"><section class="smart-form" aria-label="一键${toolName()}参数"><div class="smart-form-scroll">
 <header class="whitebg-heading"><div><h2>一键${toolName()}</h2><p>${highlights()?'上传商品图，提炼核心优势，生成带卖点标注的展示图。':hasOptions()?'上传商品图，自动识别关键部位，突出材质与工艺。':'上传商品原图，提取主体并生成纯白背景主图。'}</p></div><button class="parameter-reset" data-wb="reset" title="清空商品图片" aria-label="重置商品图片">↺</button></header>
 <div class="smart-segment" role="group" aria-label="上传模式">${[['single','单产品'],['batch','批量模式']].map(([v,n])=>`<button data-wb="uploadMode" data-value="${v}" aria-pressed="${s.uploadMode===v}">${n}</button>`).join('')}</div>
 <section class="whitebg-upload" tabindex="0" aria-label="商品图片上传区"><div class="smart-param-label whitebg-upload-label"><span>商品图片</span><span class="whitebg-upload-warning">*${batch?` 批量模式最多上传${limit}张图片`:' 单产品仅限上传一张图片'}</span><small>${refs.length} / ${limit}</small></div>
 ${refs.length?`<div class="whitebg-refs">${refs.map(a=>`<div><button data-action="preview" data-id="${a.id}" aria-label="预览${E(a.name)}"><img src="${E(a.url)}" alt="${E(a.name)}"></button><button data-wb="remove" data-id="${a.id}" aria-label="移除${E(a.name)}">×</button></div>`).join('')}</div>`:''}
 <div class="sets-upload-tile whitebg-upload-tile">
 ${refs.length<limit?`<label class="sets-upload-local"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2m-3 3 3-3 3 3M3 9v4h10V9"/></svg>本地上传<input data-wb-upload type="file" ${batch?'multiple':''} accept="image/png,image/jpeg,image/webp" aria-label="上传${toolName()}商品图" ${uploading?'disabled':''}></label>`:''}
 <button type="button" class="sets-upload-library" data-wb="library"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1"/><circle cx="5.5" cy="6" r="1"/><path d="m3 12 4-4 2 2 2-2 3 3"/></svg>资产库</button>
 <small>或拖入文件 · 支持粘贴</small></div><div class="sets-upload-help"><small>JPG / PNG / WebP · 每张 ≤ 10MB</small></div></section>
 ${hasOptions()?extraFields(s):''}
 <div class="smart-params"><label class="whitebg-model-row"><span class="whitebg-required-label"><b aria-hidden="true">*</b> 图片模型</span><select data-wb-setting="model" aria-label="${toolName()}图片模型">${models.map(m=>`<option value="${E(m)}" ${s.model===m?'selected':''}>${E(ctx.imageModelLabel(m))}</option>`).join('')}</select></label></div>
 <section class="whitebg-output">${sizePicker()}<div class="whitebg-quantity-row"><span><b>*</b> ${batch?'每张原图出图':'出图数量'}</span><div role="group" aria-label="${toolName()}出图数量">${Array.from({length:max},(_,i)=>i+1).map(n=>`<button type="button" data-wb="quantity" data-value="${n}" aria-pressed="${s.quantity===n}">${n}</button>`).join('')}</div></div></section>
</div>
 <footer class="smart-submit"><div><span>${refs.length} 张原图 × ${s.quantity} = ${refs.length*s.quantity} 张输出</span><span>${p.mode==='demo'?'演示不扣费':'按模型服务计费'}</span></div><button class="primary" data-wb="generate" ${pending||uploading||active()||!refs.length?'disabled':''}>${pending?'正在提交…':uploading?'正在上传…':active()?'任务正在生成':`生成${toolName()} ↗`}</button><p class="smart-error" role="alert"></p></footer></section>
 <section class="smart-results">${ctx.resultsHeader(p,{planning:false})}<div class="smart-results-scroll"><div data-gallery-content>${ctx.galleryContent()}</div></div></section></div>`;
}
async function setSources(ids){if(ids.includes(get().referenceId))throw Error('商品图与参考图不能重复。');get().sourceIds=ids;ctx.draft.assetIds=[...ids,get().referenceId].filter(Boolean);mark();await ctx.save();ctx.render();}
async function upload(files,reference=false){if(uploading||pending)return;const s=get(),list=[...files],max=s.uploadMode==='single'?1:maxSources();if(!list.length)return;if(reference?list.length>1:s.sourceIds.length+list.length>max)throw Error(`当前模式最多 ${max} 张图片，请先移除或切换批量模式。`);if(list.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>10*1024*1024))throw Error('仅支持 JPG、PNG、WebP，每张不超过 10MB。');uploading=true;ctx.render();try{for(const f of list){const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('读取图片失败'));reader.readAsDataURL(f);});const a=await ctx.api('/api/assets','POST',{name:f.name,data});if(!asset(a.id))ctx.state.assets.unshift(a);if(reference)await setReference(a.id);else if(!get().sourceIds.includes(a.id))await setSources([...get().sourceIds,a.id]);}}finally{uploading=false;ctx.render();}}
async function generate(){if(pending||uploading||active())return;const s=get();if(!s.sourceIds.length)throw Error('请先上传商品图片。');if(!hasOptions()&&s.sourceIds.length*s.quantity>80)throw Error('单批最多 80 张，请减少数量。');pending=true;ctx.render();try{if(s.sizeMode==='source')for(const id of s.sourceIds){const a=asset(id);if(!a)throw Error('商品图片已不可用，请重新选择。');const image=new Image();image.src=a.url;await image.decode();s.sourceSizes[id]={width:image.naturalWidth,height:image.naturalHeight};}ctx.markDirty();await ctx.save();requestId??=crypto.randomUUID();await ctx.api(`/api/projects/${ctx.draft.id}/${ctx.draft.kind}-generate`,'POST',{updatedAt:ctx.draft.updatedAt,requestId});requestId=null;await ctx.refresh();ctx.setGallerySource(ctx.draft.mode==='demo'?'examples':'results');ctx.toast(toolName()+'任务已加入队列');}finally{pending=false;ctx.render();}}
function library(reference=false){const selected=reference?[get().referenceId]:get().sourceIds;const single=reference||get().uploadMode==='single';ctx.modal(`<section class="smart-library"><h2>选择${reference?'参考图':toolName()+'商品图'}</h2><p>${single?'选择 1 张':`批量最多 ${maxSources()} 张，每张单独处理`}</p><div>${ctx.state.assets.filter(a=>!a.deleted&&['image/png','image/jpeg','image/webp'].includes(a.mime)).map(a=>`<label class="whitebg-library-item"><input type="${single?'radio':'checkbox'}" name="whitebg-source" data-wb-asset value="${a.id}" ${selected.includes(a.id)?'checked':''}><img src="${E(a.url)}" alt="${E(a.name)}"><span>${E(a.name)}</span></label>`).join('')||'<p>暂无可用图片，请先上传。</p>'}</div><button class="primary" data-wb="${reference?'pick-reference':'pick'}">使用所选图片</button></section>`);}
function compare(id){const j=ctx.state.jobs.find(j=>j.id===id),before=asset(j?.task?.sourceId),after=asset(j?.resultId);if(!before||!after)throw Error('原图或结果已不可用。');ctx.modal(`<section class="whitebg-compare"><h2>${toolName()}前后对比</h2>${j.mode==='demo'?'<p class="smart-note">本地演示排版，不代表 AI 生成效果。</p>':''}<div><figure><figcaption>原图</figcaption><img src="${E(before.url)}" alt="${toolName()}前原图"></figure><figure><figcaption>${j.mode==='demo'?'演示排版':toolName()+'结果'}</figcaption><img src="${E(after.url)}" alt="${toolName()}结果"></figure></div><p>${E(j.title)}</p><a class="outline" href="${E(after.url)}?download" download>下载结果</a></section>`);}
function decorate(){
 if(!current())return;
 for(const actions of document.querySelectorAll('.whitebg-workspace .batch-image-actions')){
  for(const el of [...actions.children]){
   if(el.matches('[data-action="edit-image-text"]')){if(el.textContent!=='编辑')el.textContent='编辑';}
   else if(!el.matches('a[download],[data-action="retry-job"]'))el.remove();
  }
 }
}
function refresh(){if(!current())return;const el=document.querySelector('.whitebg-workspace [data-gallery-content]');if(el)el.innerHTML=ctx.galleryContent();const b=document.querySelector('[data-wb="generate"]');if(b){b.disabled=pending||uploading||active()||!get().sourceIds.length;b.textContent=active()?'任务正在生成':`生成${toolName()} ↗`;}decorate();}
document.addEventListener('change',async e=>{if(!current())return;const el=e.target;try{if(el.matches('[data-detail]')){await ctx.save();}
 else if(el.matches('[data-detail-tool]')){if(el.value){get().prompt=[get().prompt,el.value].filter(Boolean).join('，').slice(0,2000);mark();await ctx.save();ctx.render();}}
 else if(el.hasAttribute('data-wb-upload'))await ctx.withBusy(()=>upload(el.files,!!el.closest('.detail-reference')));else if(el.hasAttribute('data-wb-setting')){const reopen=!!el.closest('#whitebg-size-panel'),k=el.dataset.wbSetting;
 if(['width','height'].includes(k)){
  const value=Number(el.value);if(!Number.isInteger(value)||value<256||value>4096)throw Error('宽高需为 256–4096 的整数。');
  if(sizeLinked){const other=k==='width'?'height':'width',next=Math.round(get()[other]*value/get()[k]);if(next<256||next>4096)throw Error('锁定比例后的宽高超出范围，请先解锁。');get()[other]=next;}
 }
 get()[k]=['width','height','quantity'].includes(k)?Number(el.value):el.value;mark();await ctx.save();ctx.render();if(reopen)openSizePicker();}else if(el.hasAttribute('data-wb-execution')){ctx.draft.mode=el.value;mark();await ctx.save();ctx.render();}}catch(e){error(e);}});
document.addEventListener('click',async e=>{if(!current())return;const b=e.target.closest('[data-wb]');if(!b)return;const action=b.dataset.wb;try{
 if(action==='reference-library')library(true);
 else if(action==='clear-reference')await setReference('');
 else if(action==='pick-reference'){
  const id=document.querySelector('[data-wb-asset]:checked')?.value;
  if(!id)throw Error('请选择参考图。');
  await setReference(id);document.querySelector('#dialog').close();
 }
 else if(action==='fill'||action==='polish')await ctx.withBusy(()=>assist(action));
 else if(action==='quantity'){get().quantity=Number(b.dataset.value);mark();await ctx.save();ctx.render();}
 else if(action==='size-category'){sizeCategory=b.dataset.value;ctx.render();openSizePicker();}
 else if(action==='size-link'){sizeLinked=!sizeLinked;ctx.render();openSizePicker();}
 else if(action==='size-template'){Object.assign(get(),{sizeMode:'custom',width:Number(b.dataset.width),height:Number(b.dataset.height)});mark();await ctx.save();ctx.render();openSizePicker();}
 else if(action==='size-favorite'||action==='size-favorite-current'){
  toggleSizeFavorite(action==='size-favorite'?[b.dataset.name,Number(b.dataset.width),Number(b.dataset.height),'收藏']:['自定义尺寸',get().width,get().height,'收藏']);ctx.render();openSizePicker();
 }
 else if(action==='size-picker')openSizePicker();
 else if(action==='size-done')document.querySelector('#whitebg-size-panel')?.hidePopover();
 else if(action==='pick-size'){
  const value=b.dataset.value;
  if(whitebgRatios.includes(value)){get().sizeMode='ratio';get().ratio=value;}
  else if(['custom','source'].includes(value))get().sizeMode=value;else return;
  mark();await ctx.save();ctx.render();openSizePicker();
 }
 else if(action==='pick-resolution'){
  if(get().sizeMode==='custom'||!resolutions().includes(b.dataset.value))return;
  get().resolution=b.dataset.value;mark();await ctx.save();ctx.render();openSizePicker();
 }
 else if(action==='generate')await ctx.withBusy(generate);
 else if(action==='uploadMode'){if(b.dataset.value==='single'&&get().sourceIds.length>1)throw Error('请先移除多余图片，再切换单产品模式。');get().uploadMode=b.dataset.value;get().quantity=Math.min(get().quantity,4);mark();await ctx.save();ctx.render();}
 else if(action==='sizeMode'){get().sizeMode=b.dataset.value;mark();await ctx.save();ctx.render();}
 else if(action==='remove')await setSources(get().sourceIds.filter(id=>id!==b.dataset.id));
 else if(action==='library')library();
 else if(action==='pick'){const ids=[...document.querySelectorAll('[data-wb-asset]:checked')].map(el=>el.value),max=get().uploadMode==='single'?1:maxSources();if(ids.length>max)throw Error(`最多选择 ${max} 张图片。`);await setSources(ids);document.querySelector('#dialog').close();}
 else if(action==='reset'){if(active()||pending||uploading)throw Error('请等待当前任务完成。');get().sourceSizes={};if(hasOptions())get().referenceId='';await setSources([]);}
 else if(action==='sizes')ctx.modal(`<section class="smart-size-library"><h2>常用尺寸</h2><div>${presets.map(([n,w,h],i)=>`<button data-wb="preset" data-id="${i}"><span style="aspect-ratio:${w}/${h}"></span><strong>${n}</strong><small>${w} × ${h} px</small></button>`).join('')}</div></section>`);
 else if(action==='preset'){const [,width,height]=presets[Number(b.dataset.id)];Object.assign(get(),{sizeMode:'custom',width,height});mark();await ctx.save();document.querySelector('#dialog').close();ctx.render();}
 else if(action==='compare')compare(b.dataset.id);
 }catch(e){error(e);}});
for(const type of ['dragover','drop','paste'])document.addEventListener(type,e=>{if(!current()||!e.target.closest('.whitebg-upload'))return;if(type==='dragover'){e.preventDefault();return;}const files=type==='paste'?e.clipboardData.files:e.dataTransfer.files;if(files?.length){e.preventDefault();ctx.withBusy(()=>upload(files,!!e.target.closest('.detail-reference'))).catch(error);}});
let decorationQueued=false;new MutationObserver(()=>{if(!current()||decorationQueued)return;decorationQueued=true;queueMicrotask(()=>{decorationQueued=false;decorate();});}).observe(document.querySelector('#app'),{childList:true,subtree:true});
globalThis.ShelfieWhitebg={workbench,refresh};
