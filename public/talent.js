let context,projectId='',inFlight=false,attempt=null;
const drafts=new Map();
const active=j=>['queued','running'].includes(j.status);
const defaults=()=>({name:'',gender:'女',age:'青年',appearance:'亚洲人',body:'标准',details:''});
const esc=v=>context.esc(v);
function currentDraft(){if(!drafts.has(projectId))drafts.set(projectId,defaults());return drafts.get(projectId);}
function hasActive(){return (context.state.talentJobs||[]).some(j=>j.projectId===projectId&&active(j));}
function results(){
 const jobs=context.state.talentJobs||[];
 if(!jobs.length)return '<div class="talent-empty"><span aria-hidden="true">✧</span><h3>先创建一位基准模特</h3><p>生成后在这里预览，选定的人物将用于后续服装换装。</p></div>';
 return '<div class="talent-candidates">'+jobs.slice(0,24).map(j=>{
 const a=context.state.assets.find(a=>a.id===j.resultId),chosen=a&&context.draft?.modelAssetId===a.id;
 return `<article class="talent-candidate ${chosen?'is-selected':''}">${a?`<button type="button" class="talent-preview" data-talent-action="preview" data-id="${esc(a.id)}" aria-label="预览${esc(j.name)}"><img src="${esc(a.url)}" alt="${esc(j.name)}"></button>`:`<div class="talent-job-state" role="status">${active(j)?'<span class="cloth-spinner" aria-hidden="true"></span>':''}<strong>${({queued:'等待生成',running:'正在生成模特',failed:'生成未完成'})[j.status]||'图片已归档'}</strong>${j.error?`<p>${esc(j.error)}</p>`:''}</div>`}<div class="talent-candidate-info"><strong>${esc(j.name)}</strong><small>${esc([j.config.gender,j.config.age,j.config.appearance,j.config.body].join(' · '))}</small>${a?`<button type="button" class="${chosen?'outline':'primary'}" data-talent-action="choose" data-id="${esc(a.id)}">${chosen?'当前基准模特':'设为基准模特'}</button>`:''}</div></article>`;
 }).join('')+'</div>';
}
function update(){
 const panel=document.querySelector('#talent-panel');if(!panel)return;
 const host=panel.querySelector('[data-talent-results]');if(host)host.innerHTML=results();
 const submit=panel.querySelector('[type="submit"]');if(submit){submit.disabled=inFlight||hasActive()||!context.state.settings.imageReady;submit.textContent=inFlight?'正在提交…':hasActive()?'正在生成，请稍候':'生成一张模特图';}
 const status=panel.querySelector('[data-talent-status]');if(status)status.textContent=hasActive()?'任务进行中，可以关闭窗口，完成后再回来选择。':'生成结果自动保存到素材库；每次点击生成会调用一次图片接口。';
}
function open(ctx){
 context=ctx;projectId=ctx.draft.id;const p=currentDraft(),options=ctx.state.talentOptions||{gender:['女','男'],age:['青年','中年','老年','青少年','儿童'],appearance:['亚洲人','欧美白人','东南亚人','非洲人','拉丁美洲人','中东人'],body:['标准','纤细','偏瘦','高挑','微胖','大码']};
 const labels={gender:'性别',age:'年龄段',appearance:'外观特征',body:'体型'};
 const model=ctx.draft.globalImageModel||ctx.state.settings.imageModel;
 ctx.modal(`<section id="talent-panel" class="talent-panel"><header class="talent-header"><div><span>服装套图 / 基准模特</span><h2>AI 定制模特</h2><p>先确定人物外貌，再用同一张人物图完成整套换装。</p></div>${ctx.btn('close-dialog','×','text-button','aria-label="关闭 AI 模特窗口"')}</header><div class="talent-layout"><form id="talent-form" class="talent-form"><label><span>模特名称 · 选填</span><input name="name" maxlength="60" value="${esc(p.name)}" placeholder="例如：自然通勤女模特"></label><div class="talent-fields">${Object.entries(options).map(([key,values])=>`<label><span>${labels[key]}</span><select name="${key}">${values.map(v=>`<option value="${esc(v)}" ${p[key]===v?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`).join('')}</div><label><span>外貌细节 · 最多 300 字</span><textarea name="details" rows="5" maxlength="300" placeholder="例如：黑色齐肩直发，自然五官，神态放松">${esc(p.details)}</textarea></label><div class="talent-service"><strong>${ctx.state.settings.imageReady?'图片接口已连接':'请先连接图片接口'}</strong><span>模型：${esc(ctx.imageModelLabel?ctx.imageModelLabel(model||'尚未配置'):model||'尚未配置')}<br>竖版基准照 · 每次 1 张<br>按当前服务商接口计费</span>${!ctx.state.settings.imageReady?'<a href="#settings" data-talent-action="settings">前往模型设置 ↗</a>':''}</div><button type="submit" class="primary full" ${!ctx.state.settings.imageReady||hasActive()?'disabled':''}>生成一张模特图</button><p data-talent-status class="talent-status" role="status"></p><p class="talent-note">选定之前保留当前模特。每张候选独立生成；选定后，整套服装场景共用这张人物参考图。</p></form><section class="talent-results"><div class="talent-results-heading"><h3>模特候选与记录</h3><span>可跨服装企划复用</span></div><div data-talent-results>${results()}</div></section></div></section>`);
 document.querySelector('#dialog')?.classList.add('talent-dialog');update();
}
document.addEventListener('input',event=>{if(!event.target.closest('#talent-form'))return;const p=currentDraft();if(Object.hasOwn(p,event.target.name))p[event.target.name]=event.target.value;});
document.addEventListener('submit',async event=>{
 if(event.target.id!=='talent-form')return;event.preventDefault();if(inFlight||hasActive())return;
 if(context.draft?.id!==projectId){context.toast('当前企划已切换，请重新打开模特窗口');return;}
 const submittedContext=context,submittedProjectId=projectId,submittedFields={...currentDraft()};
 inFlight=true;update();
 try{
  await submittedContext.save();if(submittedContext.draft?.id!==submittedProjectId)throw Error('企划已切换，请重新打开模特窗口');const p=submittedFields,payload={projectId:submittedProjectId,config:{gender:p.gender,age:p.age,appearance:p.appearance,body:p.body,details:p.details},name:p.name,model:context.draft.globalImageModel||context.state.settings.imageModel};
  const signature=JSON.stringify(payload);if(!attempt||attempt.signature!==signature)attempt={signature,requestId:crypto.randomUUID()};
  await context.api('/api/talent-jobs','POST',{...payload,requestId:attempt.requestId});attempt=null;await context.refresh();context.toast('模特任务已提交，完成后可选择为基准模特');
 }catch(error){context.toast(error.message);try{await context.refresh();}catch{}}
 finally{inFlight=false;update();}
});
document.addEventListener('click',async event=>{
 const b=event.target.closest('[data-talent-action]');if(!b)return;
 if(b.dataset.talentAction==='back'){open(context);return;}
 if(b.dataset.talentAction==='preview'){const a=context.state.assets.find(a=>a.id===b.dataset.id);if(!a)return;context.modal('<section class="talent-large-preview"><header><button type="button" class="outline" data-talent-action="back">← 返回模特候选</button><button type="button" class="primary" data-talent-action="choose" data-id="'+esc(a.id)+'">设为基准模特</button></header><img src="'+esc(a.url)+'" alt="'+esc(a.name)+'"></section>');return;}
 if(b.dataset.talentAction==='settings'){document.querySelector('#dialog').close();return;}
 if(b.dataset.talentAction!=='choose')return;
 if(context.draft?.id!==projectId){context.toast('当前企划已切换，请重新打开模特窗口');return;}
 try{if(context.busy)return context.toast('请等待当前操作完成');if(context.draft.assetIds.includes(b.dataset.id))throw Error('该图片已作为服装参考图，请选择另一张模特图');
 context.draft.modelAssetId=b.dataset.id;if(context.draft.cards.length)context.draft.clothingStale=true;context.markDirty();await context.save();document.querySelector('#dialog').close();context.render();context.toast('已设为基准模特');
 }catch(error){context.toast(error.message);}
});
document.addEventListener('close',event=>{if(event.target.id==='dialog')event.target.classList.remove('talent-dialog');},true);
globalThis.ShelfieTalents={open,refresh(ctx){context=ctx;if(document.querySelector('#talent-panel')&&ctx.draft?.id===projectId)update();}};
