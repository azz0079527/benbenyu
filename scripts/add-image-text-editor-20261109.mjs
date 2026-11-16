import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
const before="${['failed','succeeded'].includes(j.status)?btn('retry-job'";
if(!source.includes(before))throw new Error('Result actions missing');
source=source.replace(before,"${a&&j.status==='succeeded'&&j.mode==='live'&&a.source==='ai'?btn('edit-image-text','编辑文字','text-button',`data-id=\"${j.id}\"`):''}"+before);
source=source.replace("  else if(a==='preview'){", "  else if(a==='edit-image-text'){openImageTextEditor(b.dataset.id);}\n  else if(a==='preview'){");
const previewEnd='<a class="primary" href="${x.url}?download">下载图片 ↓</a>`);';
const previewReplacement='<a class="primary" href="${x.url}?download">下载图片 ↓</a>${(()=>{const j=state.jobs.find(j=>j.resultId===x.id&&j.status===\'succeeded\'&&j.mode===\'live\');return j&&x.source===\'ai\'?btn(\'edit-image-text\',\'编辑文字\',\'outline\',`data-id="${j.id}"`):\'\';})()}`);';
if(!source.includes(previewEnd))throw new Error('Preview actions missing');
source=source.replace(previewEnd,previewReplacement);
// Opening the editor from preview replaces the dialog content in place.
source=source.replace("if(!a||j.status!=='succeeded'||j.mode!=='live')", "if(!a||j.status!=='succeeded'||j.mode!=='live')");
fs.writeFileSync(file,source);
