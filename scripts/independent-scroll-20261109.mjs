import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
const start=source.indexOf('function render(){const formScroll='),end=source.indexOf('\n',start);
if(start<0)throw new Error('Render function missing');
let render=source.slice(start,end);
render=render.replaceAll("document.querySelector('.aplus-form-scroll')","document.querySelector('.aplus-form-scroll,.page-sets:not(.page-aplus) .brief-panels')");
source=source.slice(0,start)+render+source.slice(end);
// The monitor already owns a persistent notice; keep a single progress message.
source=source.replace(/^function showAiWritingProgress\(message\).*\r?\n/m,'');
source=source.replace(/^async function withBusy\(fn,progressMessage=''\).*$/m,"async function withBusy(fn){if(busy)return;busy=true;updateBadges();try{await fn();}finally{busy=false;updateBadges();}}");
source=source.replace("}},a==='visual-analyze'?'AI 正在分析视觉方向，请稍候…':'AI 正在分析商品与核心卖点，请稍候…');","}});");
fs.writeFileSync(file,source);
