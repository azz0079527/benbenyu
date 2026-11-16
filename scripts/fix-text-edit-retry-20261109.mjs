import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
const before="else if(a==='retry-job'){const j=state.jobs.find(x=>x.id===b.dataset.id);await save();";
if(!source.includes(before))throw new Error('Retry handler missing');
source=source.replace(before,"else if(a==='retry-job'){const j=state.jobs.find(x=>x.id===b.dataset.id);if(j.textEdit){b.disabled=true;try{await api('/api/jobs/'+j.textEdit.sourceJobId+'/edit-text','POST',j.textEdit);await refresh();render();toast('文字修改已重新加入队列');}finally{b.disabled=false;}return;}await save();");
fs.writeFileSync(file,source);
