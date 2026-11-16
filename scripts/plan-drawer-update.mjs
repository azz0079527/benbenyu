import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const start=s.indexOf('<section class="plan-panel">',s.indexOf('function workbench()'));
const end=s.indexOf('<div id="project-results">',start);
const plan=s.slice(start,end).replace('<section class="plan-panel">','');
const headingEnd=plan.indexOf('${p.cards.length?`${field(');
const body=plan.slice(headingEnd);
const helper=`let planDrawerOpen=false,planningPending=false;
function planDrawer(){const p=draft,video=p.kind==='video';return \`<button class="plan-drawer-tab" data-action="open-plan-drawer" aria-expanded="\${planDrawerOpen}" aria-controls="plan-drawer">▦<span>策划方案</span><b>\${p.cards.length}</b></button><aside id="plan-drawer" class="plan-drawer \${planDrawerOpen?'is-open':''}" role="dialog" aria-modal="false" aria-labelledby="plan-drawer-title" \${planDrawerOpen?'':'hidden'}><header class="plan-drawer-header"><div><h2 id="plan-drawer-title">\${video?'分镜策划任务列表':'电商套图策划任务列表'}</h2><p>方案与提示词可手动编辑</p></div><button data-action="close-plan-drawer" aria-label="收起策划方案">×</button></header><div class="plan-drawer-scroll"><div class="plan-drawer-summary"><strong>\${planningPending?'正在生成策划方案…':'策划方案'}</strong><span>\${planningPending?'完成后会在这里展示任务':p.cards.length+' 个任务'}</span>\${p.cards.length?btn('export','导出企划 ↓','text-button'):''}</div>${body.replace("<span class=\"tag\">${p.planSource==='ai'?'AI 策划 · '+esc(p.planModel||'文本模型'):'本地策划'}</span>",'').replace("video?'每一个好视频，都从分镜开始':'你的下一套视觉，在这里成形'","planningPending?'正在策划中…':'暂无策划任务'").replace("'添加商品图片和资料，选择视觉方向后生成可编辑方案。'","planningPending?'你可以继续浏览页面，等待策划完成。':'点击生成策划方案后，任务将在这里展示。'")}</div></aside>\`;}
function projectResultsView(){return resultsForProject()||empty('生成图片将在这里展示','策划方案在右侧栏查看和编辑，生成后可在这里预览、下载图片。');}
`;
s=s.slice(0,start)+`<section class="results-panel"><div class="panel-title"><h2>生成图片</h2>\${btn('open-plan-drawer','查看策划方案 · '+p.cards.length,'outline')}</div><div id="project-results">\${projectResultsView()}</div></section></div>\${planDrawer()}\`;}
`+s.slice(s.indexOf('function card(',end));
s=s.replace('function workbench(){',helper+'function workbench(){');
s=s.replace('function render(){shell();','function render(){const planScroll=document.querySelector(\'.plan-drawer-scroll\')?.scrollTop||0;shell();');
s=s.replace('updateBadges();}\nfunction home()',"updateBadges();const planPane=document.querySelector('.plan-drawer-scroll');if(planPane)planPane.scrollTop=planScroll;}\nfunction home()");
s=s.replace("if(a==='open-type-picker')openTypePicker();","if(a==='open-plan-drawer'){planDrawerOpen=true;render();document.querySelector('[data-action=\"close-plan-drawer\"]')?.focus();}\n  else if(a==='close-plan-drawer'){planDrawerOpen=false;render();document.querySelector('.plan-drawer-tab')?.focus();}\n  else if(a==='open-type-picker'){planDrawerOpen=false;render();openTypePicker();}");
s=s.replace("document.addEventListener('keydown',e=>{if(pickerItems", "document.addEventListener('keydown',e=>{if(planDrawerOpen&&e.key==='Escape'){planDrawerOpen=false;render();document.querySelector('.plan-drawer-tab')?.focus();}if(pickerItems");
s=s.replace("async function navigate(){customMaterialOpen=false;","async function navigate(){planDrawerOpen=false;customMaterialOpen=false;");
s=s.replace("async function newProject(kind='sets',sample=false,template=null){customMaterialOpen=false;","async function newProject(kind='sets',sample=false,template=null){planDrawerOpen=false;customMaterialOpen=false;");
s=s.replace("await save();draft=await api(`/api/projects/${draft.id}/plan`,'POST',{});dirty=false;await refresh();render();toast(","await save();planDrawerOpen=true;planningPending=true;render();try{draft=await api(`/api/projects/${draft.id}/plan`,'POST',{});dirty=false;await refresh();}finally{planningPending=false;render();}toast(");
s=s.replace("if(el)el.innerHTML=resultsForProject();","if(el)el.innerHTML=projectResultsView();");
fs.writeFileSync(path,s);
