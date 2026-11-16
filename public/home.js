// Homepage catalogs come from the same configuration as the workbenches.
const css = document.createElement('link');
css.rel = 'stylesheet'; css.href = '/home.css'; document.head.append(css);
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${{image:'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M8 7h.01',spark:'m12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2z',file:'M6 2h8l4 4v16H6zM14 2v5h4M9 11h6m-6 4h6',arrow:'M4 12h16m-6-6 6 6-6 6',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'}[name]||'M4 4h16v16H4z'}"/></svg>`;
const data={tab:'sets',brief:'',selections:{},files:[],urls:[],platform:'',market:'',language:'',model:'',resolution:'1K',ratio:'1:1',quantity:1,mode:'confirm',caseFilter:'all',panel:'directions'};
let context,pending=false;
const catalog=()=>data.tab==='aplus'?context.config.aplusModules||[]:context.config.outputTypes||[];
const selected=()=>data.selections[data.tab]||[];
const mainTabs=()=>context.modules.filter(t=>['sets','smart','aplus'].includes(t.id));
const info=()=>context.modules.find(t=>t.id===data.tab);
const options=(values,current,placeholder)=>values.map(v=>`<option value="${escape(v)}" ${v===current?'selected':''}>${escape(v||placeholder)}</option>`).join('');
function picker(key,label,values,placeholder){return `<label><select data-home-setting="${key}" aria-label="${label}">${options(values,data[key],placeholder)}</select></label>`;}
function normalize(){
 if(!context.config.markets[data.market])data.market=Object.keys(context.config.markets)[0];
 const platforms=context.config.markets[data.market]||[];if(!platforms.includes(data.platform))data.platform=platforms[0]||'';
 if(!context.config.languages.includes(data.language))data.language=context.config.languages[0];
 if(!context.config.ratios.includes(data.ratio))data.ratio=context.config.ratios[0];
 const available=catalog();if(!data.selections[data.tab])data.selections[data.tab]=available.slice(0,data.tab==='aplus'?5:4).map(t=>t.id);
 data.selections[data.tab]=selected().filter(id=>available.some(t=>t.id===id));
}
function typeButton(t){return `<button data-home-type="${escape(t.id)}" title="${escape(t.goal||t.description||t.name)}" aria-pressed="${selected().includes(t.id)}">${escape(t.name)}</button>`;}
export function renderHome(ctx){
 context=ctx;normalize();const smart=data.tab==='smart',module=info();
 return '<section class="home-stage" aria-labelledby="home-title"><div class="home-workbench-intro"><h1 id="home-title">创作工作台</h1><p class="home-subtitle">上传商品或选择方向，在工作台完善方案并生成图片。</p></div><div class="home-composer"><div class="home-composer-top"><div class="home-tabs" role="tablist" aria-label="创作方式">'+mainTabs().map(t=>'<button role="tab" aria-selected="'+(data.tab===t.id)+'" data-home-tab="'+t.id+'" tabindex="'+(data.tab===t.id?'0':'-1')+'">'+escape(t.name)+'</button>').join('')+'</div></div><div class="home-editor"><div class="home-input-row"><label class="home-upload" title="上传商品图片（选填）">'+(data.urls.length?'<img src="'+data.urls[0]+'" alt="已上传商品预览"><span class="home-file-count">'+data.files.length+' 张</span>':icon('image')+'<strong>上传商品 · 选填</strong><span>JPG / PNG / WebP</span>')+'<input type="file" id="home-upload" accept="image/png,image/jpeg,image/webp" multiple aria-label="上传产品图"></label><div class="home-description"><div class="home-description-title"><label for="home-brief">'+(smart?'创意描述':'商品卖点与描述')+'</label></div><textarea id="home-brief" maxlength="'+(smart?4000:6000)+'" placeholder="'+(smart?'描述场景、光线、构图和画面效果，参考图可选。':'填写商品名称、材质和卖点，也可以进入工作台后补充。')+'">'+escape(data.brief)+'</textarea><div class="home-file-list">'+data.files.map((f,i)=>'<button data-home-remove="'+i+'" title="移除 '+escape(f.name)+'">'+escape(f.name)+' ×</button>').join('')+'</div></div></div></div><div class="home-controls"><p>也可先不上传，直接进入</p><button class="home-start" data-home-start '+(pending?'disabled':'')+'>'+(pending?'正在进入…':'进入'+escape(module.name))+icon('arrow')+'</button></div><p class="home-inline-error" role="alert"></p></div><nav class="home-compact-tools" aria-label="更多创作入口"><span>更多工具</span>'+ctx.modules.filter(t=>!['sets','smart','aplus'].includes(t.id)).map(t=>'<a href="#'+escape(t.id)+'">'+escape(t.name)+' ↗</a>').join('')+'</nav></section>'+discovery(ctx);
}
export function homeShell(){return '';}
function repaint(){const el=document.querySelector('.page-home #content');if(el)el.innerHTML=renderHome(context);}
function error(message){const el=document.querySelector('.home-inline-error');if(el)el.textContent=message;}
function addFiles(files){for(const f of files){if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024){context.toast('请选择 10MB 以内的 JPG、PNG 或 WebP 图片');continue;}if(data.files.length>=6){context.toast('首页最多上传 6 张图片，可在工作台继续管理');break;}if(data.files.some(x=>x.name===f.name&&x.size===f.size&&x.lastModified===f.lastModified))continue;data.files.push(f);data.urls.push(URL.createObjectURL(f));}repaint();}
document.addEventListener('input',e=>{if(e.target.id==='home-brief')data.brief=e.target.value;if(e.target.dataset.homeSetting==='quantity')data.quantity=Number(e.target.value);});
document.addEventListener('change',e=>{const key=e.target.dataset.homeSetting;if(key){data[key]=key==='quantity'?Number(e.target.value):e.target.value;if(key==='market')repaint();}if(e.target.id==='home-upload'){addFiles([...e.target.files]);e.target.value='';}});
document.addEventListener('dragover',e=>{if(e.target.closest('.home-editor'))e.preventDefault();});
document.addEventListener('drop',e=>{if(e.target.closest('.home-editor')){e.preventDefault();addFiles([...e.dataTransfer.files]);}});
async function start(analyze=false){
 if(pending)return;
 if(analyze&&!data.files.length){error('请先上传商品图片。');return;}
 if(data.tab==='smart'&&(!Number.isInteger(data.quantity)||data.quantity<1||data.quantity>20)){error('出图数量需为 1–20 张。');return;}
 if(analyze&&!context.settings.textReady){error('文本服务暂未就绪，请联系管理员配置后使用 AI 帮写。');return;}
 pending=true;let failure='';repaint();try{await context.start({...data,selected:[...selected()],analyze});}catch(e){failure=e.message;context.toast(e.message);}finally{pending=false;if(document.querySelector('.page-home')){repaint();if(failure)error(failure);}} 
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-home-tab],[data-home-type],[data-home-remove],[data-home-help],[data-home-start]');if(!b||pending)return;
 if(b.dataset.homeTab){data.tab=b.dataset.homeTab;repaint();return;}
 if(b.dataset.homeType){const id=b.dataset.homeType,values=selected();if(!values.includes(id)&&values.length>=25){context.toast('最多选择 25 张出图任务');return;}data.selections[data.tab]=values.includes(id)?values.filter(t=>t!==id):[...values,id];document.querySelectorAll('[data-home-type]').forEach(el=>el.setAttribute('aria-pressed',String(selected().includes(el.dataset.homeType))));document.querySelector('#home-count').textContent=selected().length;return;}
 if(b.dataset.homeRemove!==undefined){const i=Number(b.dataset.homeRemove);URL.revokeObjectURL(data.urls[i]);data.urls.splice(i,1);data.files.splice(i,1);repaint();return;}
 if(b.hasAttribute('data-home-help'))void start(true);
 if(b.hasAttribute('data-home-start'))void start();
});

function discovery(ctx){
 const assets=new Map((ctx.assets||[]).filter(a=>!a.deleted&&a.mime?.startsWith('image/')).map(a=>[a.id,a]));
 const projects=new Map((ctx.projects||[]).map(p=>[p.id,p]));
 const jobs=(ctx.jobs||[]).filter(j=>j.status==='succeeded'&&j.mode!=='demo'&&assets.has(j.resultId));
 const image=(a,alt,cls='')=>a?'<img class="'+cls+'" src="'+escape(a.url)+'" alt="'+escape(alt)+'" loading="lazy" decoding="async">':'';
 const heading=(id,title,note,link)=>'<div class="home-section-heading"><p id="'+id+'">'+note+'</p>'+link+'</div>';
 const link=(href,text)=>'<a class="home-section-link" href="#'+href+'">'+text+' '+icon('arrow')+'</a>';
 const types=['poster','scene','benefit','specs'].map(id=>ctx.config.outputTypes.find(t=>t.id===id)).filter(Boolean);
 const cards=types.map(t=>{
  const job=jobs.find(j=>j.task?.typeId===t.id),source=job?.assetIds?.map(id=>assets.get(id)).find(Boolean),result=assets.get(job?.resultId);
  return '<button class="home-feature-card" data-home-preset="'+escape(t.id)+'"><div class="home-comparison">'+(result?'<div class="home-before">'+image(source,'商品原图')+'<span>原图</span></div><span class="home-comparison-arrow">→</span><div class="home-after">'+image(result,t.name+'作品')+'<span>生成效果</span></div>':'<div class="home-feature-empty">'+icon('image')+'<strong>'+escape(t.name)+'</strong><span>上传商品，开启创作</span></div>')+'</div><div class="home-feature-body"><strong>'+escape(t.name)+'</strong><span>使用此方向 '+icon('arrow')+'</span></div></button>';
 }).join('');
 const batches=(ctx.batches||[]).map(b=>{const results=jobs.filter(j=>b.jobIds?.includes(j.id));return {b,results,kind:b.snapshot?.kind||projects.get(b.projectId)?.kind||'sets'};}).filter(x=>x.results.length>=2);
 const kinds=[...new Set(batches.map(x=>x.kind))],names={sets:'商品套图',aplus:'A+ 详情页',clothing:'服装商拍',replica:'爆款复刻',smart:'智能创作',anyedit:'AI 修图'};
 if(data.caseFilter!=='all'&&!kinds.includes(data.caseFilter))data.caseFilter='all';
 const cases=batches.filter(x=>data.caseFilter==='all'||x.kind===data.caseFilter).slice(0,6).map(({b,results,kind})=>{
  const original=results[0].assetIds?.map(id=>assets.get(id)).find(Boolean);
  return '<article class="home-case-card"><div class="home-case-art"><div class="home-case-original">'+image(original,'商品原图')+'<span>原图</span></div><div class="home-case-results">'+results.slice(0,4).map(j=>'<button data-action="preview" data-id="'+escape(j.resultId)+'" aria-label="查看'+escape(assets.get(j.resultId)?.name||'生成作品')+'">'+image(assets.get(j.resultId),assets.get(j.resultId)?.name)+'</button>').join('')+'</div><span class="home-case-count">'+results.length+' 张成图</span></div><div class="home-case-body"><span>'+escape(names[kind]||kind)+'</span><h3>'+escape(b.projectName||'商品视觉企划')+'</h3><div><button data-action="preview" data-id="'+escape(results[0].resultId)+'">查看作品</button><button data-action="restore-batch" data-id="'+escape(b.id)+'">再次创作 '+icon('arrow')+'</button></div></div></article>';
 }).join('');

 const templates=(ctx.config.templates||[]).map(t=>'<button class="home-workflow-card" data-home-template="'+escape(t.id)+'" style="--template-ground:'+escape(t.color||'#e9eee7')+'"><div class="home-workflow-art"><span>'+escape(t.tag)+'</span><strong>'+escape(t.style)+'</strong><div class="home-workflow-pages">'+Array.from({length:Math.min(t.count,8)},(_,n)=>'<i style="--page:'+n+'"></i>').join('')+'</div><small>风格参数模板 · '+t.count+' 张</small></div><div class="home-workflow-body"><strong>'+escape(t.title)+'</strong><span>使用模板 '+icon('arrow')+'</span></div></button>').join('');
 const panels={
  directions:heading('home-images-title','推荐方向','选择方向后，直接进入工作台补充商品资料。',link('sets','全部方向'))+'<div class="home-feature-grid">'+cards+'</div>',
  templates:heading('home-templates-title','工作流模板','带入视觉风格与张数，再完善商品资料。',link('templates','全部模板'))+'<div class="home-workflow-grid">'+templates+'</div>',
  recent:heading('home-cases-title','最近作品','查看生成结果，或带入原方案继续创作。',link('history','全部历史'))+'<div class="home-case-filters" role="group" aria-label="作品分类">'+['all',...kinds].map(k=>'<button data-home-filter="'+escape(k)+'" aria-pressed="'+(data.caseFilter===k)+'">'+escape(k==='all'?'全部作品':names[k]||k)+'</button>').join('')+'</div>'+(cases?'<div class="home-case-grid">'+cases+'</div>':'<div class="home-cases-empty">完成一组商品图后，作品会自动展示在这里。<a href="#sets">开始商品套图 →</a></div>')
 };
 return '<div class="home-discovery"><div class="home-discovery-tabs" role="tablist" aria-label="创作资源">'+[['directions','推荐方向'],['templates','模板'],['recent','最近作品']].map(([id,title])=>'<button id="home-resource-'+id+'" role="tab" data-home-panel="'+id+'" aria-selected="'+(data.panel===id)+'" aria-controls="home-resource-content" tabindex="'+(data.panel===id?'0':'-1')+'">'+title+'</button>').join('')+'</div><section class="home-discovery-section" id="home-resource-content" role="tabpanel" aria-labelledby="home-resource-'+data.panel+'">'+panels[data.panel]+'</section></div>';

}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-home-preset],[data-home-template],[data-home-filter],[data-home-panel]');if(!b||pending)return;
 if(b.dataset.homePreset){data.tab='sets';data.selections.sets=[b.dataset.homePreset];normalize();await start();return;}
 if(b.dataset.homePanel){data.panel=b.dataset.homePanel;repaint();document.querySelector('[data-home-panel="'+data.panel+'"]')?.focus({preventScroll:true});return;}
 if(b.dataset.homeFilter){const top=window.scrollY;data.caseFilter=b.dataset.homeFilter;repaint();window.scrollTo(0,top);}
 if(b.dataset.homeTemplate){pending=true;try{await context.applyTemplate(b.dataset.homeTemplate);}catch(err){context.toast(err.message);}finally{pending=false;}}
});

document.addEventListener('keydown',e=>{
 const b=e.target.closest('[data-home-panel],[data-home-tab]');if(!b||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 const attr=b.hasAttribute('data-home-panel')?'data-home-panel':'data-home-tab',items=[...b.parentElement.querySelectorAll('['+attr+']')];
 const index=e.key==='Home'?0:e.key==='End'?items.length-1:(items.indexOf(b)+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;
 e.preventDefault();const id=items[index].getAttribute(attr);items[index].click();document.querySelector('['+attr+'="'+id+'"]')?.focus({preventScroll:true});
});

document.addEventListener('click',e=>{const menu=document.querySelector('.online-service-header .home-service-menu[open]');if(menu&&!menu.contains(e.target))menu.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.querySelector('.online-service-header .home-service-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus();}}});
