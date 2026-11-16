import fs from 'node:fs';const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
s=s.replace("let gallerySource='results'","let gallerySpaceId='',gallerySpaceMenu=false;\nlet gallerySource='results'");
const helpers=`function selectedGallerySpace(){return (state.projectSpaces||[]).find(s=>s.id===gallerySpaceId)||(state.projectSpaces||[]).find(s=>s.id===draft?.projectSpaceId)||(state.projectSpaces||[])[0];}
function gallerySpacePicker(){if(galleryGrouping!=='project')return '';const current=selectedGallerySpace();return \`<div class="gallery-space-picker"><button data-space-toggle aria-expanded="\${gallerySpaceMenu}" title="\${esc(current?.name||'选择项目')}">▱ 项目：<strong>\${esc(current?.name||'选择项目')}</strong><span>⌄</span></button><button data-space-new aria-label="新建项目">＋</button>\${gallerySpaceMenu?\`<div class="gallery-space-menu"><div class="gallery-space-list">\${(state.projectSpaces||[]).map(s=>\`<button data-space-select="\${esc(s.id)}" aria-pressed="\${s.id===current?.id}"><span>▱</span><strong>\${esc(s.name)}</strong>\${s.id===current?.id?'✓':''}</button>\`).join('')||'<p>暂无项目</p>'}</div><button data-space-new>＋ 新建项目</button></div>\`:''}</div>\`;}
function refreshGalleryToolbar(){const toolbar=document.querySelector('.gallery-toolbar');if(toolbar)toolbar.outerHTML=galleryToolbar();refreshGallery();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-space-toggle],[data-space-new],[data-space-select]');if(b){if(b.hasAttribute('data-space-new')){gallerySpaceMenu=false;refreshGalleryToolbar();openProjectSpaceDialog();}else if(b.hasAttribute('data-space-select')){gallerySpaceId=b.dataset.spaceSelect;gallerySpaceMenu=false;refreshGalleryToolbar();}else{gallerySpaceMenu=!gallerySpaceMenu;refreshGalleryToolbar();}return;}if(gallerySpaceMenu&&!e.target.closest('.gallery-space-picker')&&!e.target.closest('[data-gallery-group="project"]')){gallerySpaceMenu=false;refreshGalleryToolbar();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&gallerySpaceMenu){gallerySpaceMenu=false;refreshGalleryToolbar();}});
`;
s=s.replace('function galleryToolbar(){',helpers+'function galleryToolbar(){');
s=s.replace("+'</div><div class=\"gallery-display-controls\">'","+'</div>'+gallerySpacePicker()+'<div class=\"gallery-display-controls\">'");
// The toolbar template continues directly into its first button.
s=s.replace("+'</div><div class=\"gallery-display-controls\"><button", "+'</div>'+gallerySpacePicker()+'<div class=\"gallery-display-controls\"><button");
s=s.replace("if(b.dataset.galleryGroup==='project'){openProjectSpaceDialog();return;}","if(b.dataset.galleryGroup==='project'){if(!(state.projectSpaces||[]).length){openProjectSpaceDialog();return;}galleryGrouping='project';gallerySpaceMenu=true;refreshGalleryToolbar();return;}");
s=s.replace("draft.projectSpaceId=result.space.id;", "gallerySpaceId=result.space.id;gallerySpaceMenu=false;draft.projectSpaceId=result.space.id;");
s=s.replace("galleryGrouping!=='project'||!draft.projectSpaceId||p.projectSpaceId===draft.projectSpaceId", "galleryGrouping!=='project'||p.projectSpaceId===selectedGallerySpace()?.id");
s=s.replace("galleryGrouping==='project'&&draft.projectSpaceId?", "galleryGrouping==='project'&&selectedGallerySpace()?");
s=s.replace("(state.projectSpaces||[]).find(s=>s.id===draft.projectSpaceId)?.name", "selectedGallerySpace()?.name");
fs.writeFileSync(path,s);
