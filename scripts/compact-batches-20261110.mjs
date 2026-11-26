import fs from 'node:fs';
const root='D:/电商/APP/chatGPT/shiguang-studio/';
let s=fs.readFileSync(root+'public/app.js','utf8');
s=s.replace('<div class="panel-title"><h2>创作简报</h2><span class="brief-autosave">自动保存</span></div>','');
const a=s.indexOf('function batchPanels('),b=s.indexOf('\n',a);
const old=s.slice(a,b);
s=s.slice(0,a)+`function compactBatchImage(j){const a=asset(j.resultId);return \`<article class="batch-image-tile"><div class="batch-image-frame">\${a?\`<button data-action="preview" data-id="\${a.id}" aria-label="查看\${esc(j.title)}"><img src="\${a.url}" alt="\${esc(j.title)}" loading="lazy"></button>\`:\`<div class="batch-image-pending \${j.status}" role="status">\${esc(statusNames[j.status])}\${j.error?'<small>'+esc(j.error)+'</small>':''}</div>\`}</div><div class="batch-image-actions">\${a&&j.mode==='live'&&a.source==='ai'?btn('edit-image-text','编辑文字','text-button',\`data-id="\${j.id}"\`):''}\${a?\`<a href="\${a.url}?download" download class="text-button">下载</a>\`:''}\${j.status==='failed'?btn('retry-job','重试','text-button',\`data-id="\${j.id}"\`):''}<span title="\${esc(j.title)}">\${esc(j.title)}</span></div></article>\`;}
function compactBatchPanels(list,visibleJobs){return list.map(b=>{const p=state.projects.find(p=>p.id===b.projectId);return \`<article class="batch-panel compact-batch"><header class="compact-batch-header"><div class="compact-batch-meta"><span class="batch-kind">\${esc(names[p?.kind]||'电商套图')}</span><time datetime="\${esc(b.createdAt)}">\${esc(new Date(b.createdAt).toLocaleString('zh-CN',{hour12:false}))}</time></div><div class="compact-batch-actions">\${btn('restore-batch','查看并再次创作','batch-recreate',\`data-id="\${b.id}"\`)}\${btn('batch-add-project','加入项目','outline',\`data-id="\${b.projectId}"\`)}<a class="text-button" href="/api/batches/\${b.id}/export">打包下载</a><details class="batch-more"><summary aria-label="更多批次操作">⋯</summary><div class="batch-more-menu">\${btn('batch-guidance','查看策划指导','text-button',\`data-id="\${b.id}"\`)}\${b.counts.failed?btn('retry-batch','只重试失败项','text-button',\`data-id="\${b.id}"\`):''}</div></details></div></header><div class="compact-batch-images">\${(visibleJobs||state.jobs).filter(j=>j.batchId===b.id).sort((a,b)=>a.cardIndex-b.cardIndex||a.outputIndex-b.outputIndex).map(compactBatchImage).join('')}</div></article>\`;}).join('');}
`+old.replace("if(!list.length)return '';", "if(!list.length)return '';if(draft?.kind==='sets')return compactBatchPanels(list,visibleJobs);")+s.slice(b);
const needle="  else if(a==='restore-batch')";
s=s.replace(needle,`  else if(a==='batch-guidance'){const batch=state.batches.find(v=>v.id===b.dataset.id);if(batch)modal('<h2>本批策划指导</h2><p style="white-space:pre-wrap;line-height:1.8">'+esc(batch.globalVisualDirection||'暂无策划指导')+'</p>');}
  else if(a==='batch-add-project'){await save();const p=state.projects.find(p=>p.id===b.dataset.id);if(p){if(draft?.id!==p.id){await leaveWorkspace();draft=structuredClone(p);route=p.kind;dirty=false;historyReplace('#'+route+'/'+p.id);render();}openProjectSpaceDialog();}}
`+needle);
fs.writeFileSync(root+'public/app.js',s);
fs.appendFileSync(root+'public/style.css',`
.page-sets .compact-batch{padding:12px;border-color:#e0e6ed;overflow:visible}
.compact-batch-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:4px 6px 12px;border-bottom:1px dashed #e2e8ef}
.compact-batch-meta,.compact-batch-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.batch-kind{font-size:12px;font-weight:600;border:1px solid #dce4ec;border-radius:12px;padding:3px 10px;color:#294458;background:#f8fafc}
.compact-batch-meta time{font-size:12px;color:#75899e}
.compact-batch-actions button,.compact-batch-actions a{font-size:12px;white-space:nowrap}
.batch-recreate{background:var(--color-primary);color:var(--color-on-primary);border:1px solid var(--color-primary);border-radius:18px;padding:8px 14px}
.batch-recreate:hover{background:var(--color-primary-hover)}
.compact-batch-actions .outline{padding:7px 12px;border-radius:18px;border-color:#dce4ec}
.compact-batch-images{display:flex;gap:12px;overflow-x:auto;overscroll-behavior-x:contain;padding-top:12px;padding-bottom:5px}
.batch-image-tile{flex:0 0:280px;flex:0 0 clamp(220px,24vw,280px);min-width:0}
.batch-image-frame{height:350px;background-color:#fff;background-image:conic-gradient(#edf1f5 25%,transparent 0 50%,#edf1f5 0 75%,transparent 0);background-size:18px 18px;border-radius:7px;overflow:hidden}
.batch-image-frame>button{width:100%;height:100%;display:block;padding:0}
.batch-image-frame img{width:100%;height:100%;display:block;object-fit:contain}
.batch-image-pending{height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:20px;gap:12px;font-size:13px;color:#53677a;background:#f5f8fb}
.batch-image-pending.failed{color:#a44a38}.batch-image-pending small{line-height:1.6;overflow-wrap:anywhere}
.batch-image-actions{display:flex;align-items:center;gap:12px;padding:8px 0 0;font-size:12px;min-width:0}
.batch-image-actions>span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#53677a;flex:1}
.batch-image-actions>a,.batch-image-actions>button{flex-shrink:0}
.compact-batch .batch-more{position:relative;margin:0}
.batch-more>summary{display:grid;place-items:center;width:32px;height:32px;border:1px solid #dce4ec;border-radius:50%;font-size:20px;list-style:none;cursor:pointer}.batch-more>summary::-webkit-details-marker{display:none}
.batch-more-menu{position:absolute;right:0;top:38px;z-index:20;min-width:155px;padding:8px;background:white;border:1px solid #e0e6ed;border-radius:8px;box-shadow:0 6px 20px #19344818;display:grid;gap:6px}
.batch-more-menu .text-button{padding:8px;text-align:left}
@media(max-width:800px){.compact-batch-header{align-items:flex-start;flex-direction:column}.compact-batch-actions{gap:8px}.batch-image-frame{height:300px}}
`.replace('flex:0 0:280px;',''));
