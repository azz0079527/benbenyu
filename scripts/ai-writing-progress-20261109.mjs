import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
const before="finally{updateMonitor();}});";
if(source.split(before).length!==2)throw new Error('Analysis handler not uniquely located');
source=source.replace(before,"finally{updateMonitor();}},a==='visual-analyze'?'AI 正在分析视觉方向，请稍候…':'AI 正在分析商品与核心卖点，请稍候…');");
fs.writeFileSync(file,source);
