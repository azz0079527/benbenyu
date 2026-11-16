import fs from 'node:fs';
const root='D:/电商/APP/chatGPT/shiguang-studio/';
let s=fs.readFileSync(root+'public/app.js','utf8');
s=s.replace('function compactBatchPanels(list,visibleJobs){','const collapsedBatchImages=new Set();\nfunction compactBatchPanels(list,visibleJobs){');
s=s.replace('<div class="compact-batch-images">${(visibleJobs||state.jobs)', '<div class="compact-batch-images" id="batch-images-${esc(b.id)}" ${collapsedBatchImages.has(b.id)?\'hidden\':\'\'}>${(visibleJobs||state.jobs)');
s=s.replace(".map(compactBatchImage).join('')}</div></article>`;", ".map(compactBatchImage).join('')}</div><div class=\"batch-images-footer\"><button data-action=\"toggle-batch-images\" data-id=\"${esc(b.id)}\" aria-controls=\"batch-images-${esc(b.id)}\" aria-expanded=\"${!collapsedBatchImages.has(b.id)}\">${collapsedBatchImages.has(b.id)?'展开图片 ⌄':'收起图片 ⌃'}</button></div></article>`;");
s=s.replace("  else if(a==='batch-guidance')",`  else if(a==='toggle-batch-images'){const id=b.dataset.id,collapsed=!collapsedBatchImages.has(id);if(collapsed)collapsedBatchImages.add(id);else collapsedBatchImages.delete(id);const images=document.getElementById(b.getAttribute('aria-controls'));if(images)images.hidden=collapsed;b.setAttribute('aria-expanded',String(!collapsed));b.textContent=collapsed?'展开图片 ⌄':'收起图片 ⌃';if(collapsed)b.closest('.compact-batch')?.scrollIntoView({block:'nearest'});}
  else if(a==='batch-guidance')`);
fs.writeFileSync(root+'public/app.js',s);
fs.appendFileSync(root+'public/style.css',`
.compact-batch-images{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));overflow:visible;gap:16px 12px}
.compact-batch-images[hidden]{display:none}
.compact-batch-images .batch-image-frame{height:auto;aspect-ratio:3/4}
.batch-images-footer{display:flex;justify-content:center;padding:16px 0 2px}
.batch-images-footer button{padding:7px 18px;border-radius:18px;background:#e9f2dc;color:#385823;font-size:12px}
.batch-images-footer button:hover{background:#dcebc7}
@media(max-width:700px){.compact-batch-images{grid-template-columns:repeat(2,minmax(0,1fr))}}
`);
