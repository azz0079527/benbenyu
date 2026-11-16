import fs from 'node:fs';
const root='D:/电商/APP/chatGPT/shiguang-studio/';
const path=root+'public/app.js';
let s=fs.readFileSync(path,'utf8');
const start=s.indexOf('function card(c,i,video){'),end=s.indexOf('\n',start);
let card=s.slice(start,end);
card=card.replace('function card(c,i,video){return','const expandedPlanCards=new Set();\nfunction card(c,i,video){const expanded=expandedPlanCards.has(c.id);return');
card=card.replace('<article class="plan-card">','<article class="plan-card collapsible-plan-card">');
const a=card.indexOf('<input class="card-title"'),b=card.indexOf("${field('任务目的 / 构图'");
card=card.slice(0,a)+'<strong class="plan-task-title">${esc(c.title)}</strong><button type="button" class="plan-detail-toggle" data-action="toggle-plan-details" data-id="${esc(c.id)}" aria-expanded="${expanded}" aria-controls="plan-details-${esc(c.id)}">${expanded?\'收起详情\':\'展开详情\'} <span aria-hidden="true">${expanded?\'⌃\':\'⌄\'}</span></button></div><div class="plan-task-details" id="plan-details-${esc(c.id)}" ${expanded?\'\':\'hidden\'}>${field(\'任务名称\',`<input class="card-title" data-card="${c.id}" data-key="title" value="${esc(c.title)}" aria-label="任务名称">`)}'+card.slice(b);
card=card.replace('</article>`;}','</div></article>`;}');
s=s.slice(0,start)+card+s.slice(end);
const needle="  else if(a==='close-plan-drawer')";
s=s.replace(needle,`  else if(a==='toggle-plan-details'){const id=b.dataset.id;if(expandedPlanCards.has(id))expandedPlanCards.delete(id);else expandedPlanCards.add(id);const panel=document.getElementById(b.getAttribute('aria-controls'));const expanded=expandedPlanCards.has(id);if(panel)panel.hidden=!expanded;b.setAttribute('aria-expanded',String(expanded));b.innerHTML=(expanded?'收起详情':'展开详情')+' <span aria-hidden="true">'+(expanded?'⌃':'⌄')+'</span>';}
`+needle);
s=s.replace("if(el.dataset.key==='description')c.role=el.value;","if(el.dataset.key==='title'){const title=el.closest('.collapsible-plan-card')?.querySelector('.plan-task-title');if(title)title.textContent=el.value;}if(el.dataset.key==='description')c.role=el.value;");
fs.writeFileSync(path,s);
fs.appendFileSync(root+'public/style.css',`\n/* Compact planning tasks with independent detail panels. */
.collapsible-plan-card .card-heading{display:flex;align-items:center;gap:10px;margin-bottom:0}
.collapsible-plan-card .card-heading .check{flex-shrink:0}
.plan-task-title{flex:1;min-width:0;font-size:14px;line-height:1.6;font-weight:600;color:#344f3c;overflow-wrap:anywhere}
.plan-detail-toggle{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;padding:7px 8px;border-radius:6px;font-size:12px;color:#3e654a;white-space:nowrap}
.plan-detail-toggle:hover{background:#edf4ee}
.plan-task-details{margin-top:16px;padding-top:16px;border-top:1px solid #dce5de}
.plan-task-details[hidden]{display:none}
.plan-task-details .card-title{width:100%}
`);
console.log('Updated compact planning cards');
