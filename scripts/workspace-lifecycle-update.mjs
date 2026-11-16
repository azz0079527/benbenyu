import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const at=s.indexOf('async function navigate(){'),end=s.indexOf('\nasync function withBusy',at);
if(at<0||end<0)throw Error('Navigation not found');
s=s.slice(0,at)+`async function leaveWorkspace(){await save();if(draft&&['sets','aplus','single','video'].includes(route))await api('/api/projects/'+draft.id+'/leave','POST',{});draft=null;dirty=false;clearTimeout(saveTimer);}
function generatedProjects(){const ids=new Set([...state.jobs.map(j=>j.projectId),...(state.batches||[]).map(b=>b.projectId)]);return state.projects.filter(p=>ids.has(p.id));}
async function navigate(){briefTab='product';planDrawerOpen=false;customMaterialOpen=false;if(pickerItems)closeTypePicker();const [r,k]=location.hash.slice(1).split('/');const next=names[r]?r:'home';if(busy){historyReplace(draft?'#'+route+'/'+draft.id:'#'+route);toast('当前操作进行中，请完成后再切换功能');return;}if(draft&&(next!==route||k!==draft.id))await leaveWorkspace();else await save();route=next;filter='all';await refresh();if(['sets','aplus','single','video'].includes(route)){const found=k?state.projects.find(p=>p.id===k&&p.kind===route&&!p.workspaceClosed):null;if(!found){await newProject(route);return;}draft=structuredClone(found);dirty=false;historyReplace('#'+route+'/'+draft.id);}else draft=null;render();}
`+s.slice(end);
s=s.replace("async function newProject(kind='sets',sample=false,template=null){briefTab=", "async function newProject(kind='sets',sample=false,template=null){await leaveWorkspace();briefTab=");
s=s.replace('projectList(state.projects.slice(0,3))','projectList(generatedProjects().slice(0,3))');
s=s.replace('${state.projects.length}<small>份灵感已保存','${generatedProjects().length}<small>份生成记录');
s=s.replace('最近的商品企划','最近生成记录');
s=s.replace('function history(){const jobs=', 'function history(){const projects=generatedProjects();const jobs=');
s=s.replace('<h2>已保存企划</h2><span>${state.projects.length} 份</span></div>${projectList(state.projects)}','<h2>历史生成</h2><span>${projects.length} 份</span></div>${projectList(projects)}');
s=s.replace("else if(a==='restore-batch'){await save();", "else if(a==='restore-batch'){await leaveWorkspace();");
fs.writeFileSync(path,s);
