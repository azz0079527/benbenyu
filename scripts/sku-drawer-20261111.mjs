import fs from 'node:fs';
const root='D:/电商/APP/chatGPT/shiguang-studio/';
let s=fs.readFileSync(root+'public/app.js','utf8');
s=s.replace('function skuPanel(p){','function skuEditorContent(p){');
const at=s.indexOf('function skuEditorContent(p){');
s=s.slice(0,at)+`let skuDrawerProjectId=null;
function skuPanel(p){if(p.kind!=='sets')return '';return \`<section class="sku-panel sku-panel-compact"><div class="row spread"><strong>多规格商品</strong><label class="check"><input type="checkbox" data-multi-sku \${p.multiSku?'checked':''}>启用多 SKU</label></div>\${p.multiSku?'<div class="row spread"><small>已添加 '+(p.skus||[]).length+' 个规格</small>'+btn('open-sku-drawer','管理 SKU →','text-button')+'</div>':''}</section>\`;}
function skuDrawer(p){if(p.kind!=='sets'||!p.multiSku||skuDrawerProjectId!==p.id)return '';return \`<aside id="sku-drawer" class="plan-drawer sku-drawer" role="dialog" aria-modal="false" aria-labelledby="sku-drawer-title"><header class="plan-drawer-header"><div><h2 id="sku-drawer-title">管理商品 SKU</h2><p>绑定各款图片，填写独立材质、温度范围和参数。</p></div><button data-action="close-sku-drawer" aria-label="关闭 SKU 管理">×</button></header><div class="sku-drawer-scroll">\${skuEditorContent(p)}</div><footer>\${btn('close-sku-drawer','完成','primary full')}</footer></aside>\`;}
`+s.slice(at);
// Avoid a second enable switch inside the editor.
const a=s.indexOf('function skuEditorContent(p){'),b=s.indexOf('\n',a);
let editor=s.slice(a,b);
const h=editor.indexOf('<div class="row spread">'),e=editor.indexOf('${p.multiSku?',h);
editor=editor.slice(0,h)+editor.slice(e);
s=s.slice(0,a)+editor+s.slice(b);
const start=s.indexOf('function setsWorkbench(){'),end=s.indexOf('\nfunction workbench()',start);
let part=s.slice(start,end).replace('${planDrawer()}`;','${planDrawer()}${skuDrawer(p)}`;');
s=s.slice(0,start)+part+s.slice(end);
s=s.replace('draft.multiSku=el.checked;draft.skus||=[];',"draft.multiSku=el.checked;skuDrawerProjectId=el.checked?draft.id:null;if(el.checked)planDrawerOpen=false;draft.skus||=[];");
s=s.replace("  else if(a==='open-plan-drawer'){planDrawerOpen=true;", "  else if(a==='open-plan-drawer'){skuDrawerProjectId=null;planDrawerOpen=true;");
s=s.replace("  if(a==='sku-add')", "  if(a==='open-sku-drawer'){skuDrawerProjectId=draft.id;planDrawerOpen=false;render();}\n  else if(a==='close-sku-drawer'){skuDrawerProjectId=null;render();document.querySelector('[data-action=\"open-sku-drawer\"]')?.focus();}\n  else if(a==='sku-add')");
fs.writeFileSync(root+'public/app.js',s);
fs.appendFileSync(root+'public/style.css',`
.sku-drawer{z-index:65}
.sku-drawer-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 20px}
.sku-drawer .sku-panel{border:0;margin:0}
.sku-drawer .field input,.sku-drawer .field textarea{width:100%;border:1px solid #c7d7df;border-radius:6px;padding:9px;font-size:13px}
.sku-drawer footer{padding:14px 20px;border-top:1px solid #dce5de;flex-shrink:0}
.sku-panel-compact small{font-size:12px;color:#657269}
`);
// Both planning and execution receive the rule, including existing plans.
s=fs.readFileSync(root+'lib/sku.mjs','utf8');
const rule='内部款式标识仅用于图片绑定和任务分配，不是画面文案。不得在成图中添加“出镜款”“SKU”“款式编号”“参考图编号”或独立的款式代号（如2A、规格1），即使旧提示词要求也应省略。只有用户明确要求在图片上标注真实对外销售型号时才展示该型号；多款区分优先用已确认的容量、颜色等顾客可理解的属性，不把内部名称直接印到图片角落。';
s=s.replace('return `多SKU整套策划：','return `'+rule+'\n多SKU整套策划：');
s=s.replace('return `\\n本图SKU清单','return `\\n'+rule+'\\n本图SKU清单');
fs.writeFileSync(root+'lib/sku.mjs',s);
