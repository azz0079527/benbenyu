import fs from 'node:fs';
const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
const start=s.indexOf('function styleExploration('),end=s.indexOf("let monitorKind=",start);
s=s.slice(0,start)+`function styleExploration(p){return \`<div class="row spread"><h3 class="small-title">视觉探索</h3><div class="row">\${btn('visual-analyze','AI帮写','text-button')}\${btn('visual-monitor','耗时监控','text-button')}</div></div><p class="muted">结合商品图片与资料探索方向，选中后可在风格描述中查看和编辑。</p>\${p.styleDirections?.length?\`<div class="style-options ai-style-options" aria-label="AI 视觉方向">\${p.styleDirections.map((d,i)=>\`<button data-action="choose-direction" data-id="\${esc(d.id)}" class="style-option \${p.selectedStyleDirectionId===d.id?'chosen':''}" aria-pressed="\${p.selectedStyleDirectionId===d.id}"><i style="background:\${['#9baa91','#d9b99a','#99b2c4'][i%3]}"></i><span>\${esc(d.title)}</span></button>\`).join('')}</div>\`:''}\`;}
`+s.slice(end);
s=s.replace('draft.style=`${d.title}。配色：','draft.style=`${d.title}。${d.reason?\'方向说明：\'+d.reason+\'。\':\'\'}配色：');
s=s.replace("const planScroll=document.querySelector('.plan-drawer-scroll')?.scrollTop||0;shell();", "const planScroll=document.querySelector('.plan-drawer-scroll')?.scrollTop||0;const styleHeight=document.querySelector('textarea[data-field=\"style\"]')?.style.height;shell();");
s=s.replace("if(planPane)planPane.scrollTop=planScroll;}","if(planPane)planPane.scrollTop=planScroll;const styleInput=document.querySelector('textarea[data-field=\"style\"]');if(styleInput&&styleHeight)styleInput.style.height=styleHeight;}");
fs.writeFileSync(path,s);
