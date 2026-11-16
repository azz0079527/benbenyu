import fs from 'node:fs';
const file=new URL('../public/app.js',import.meta.url);
let source=fs.readFileSync(file,'utf8');
source=source.replace('确定要重置当前面板的出图参数吗？','确定要清空当前面板的商品资料和策划内容吗？').replace('模型、分辨率、比例、出图类型及执行方式将恢复默认。','清空已上传的图片、商品名称、材质、卖点、视觉分析与策划方案，出图设置恢复默认。素材库、已生成图片和历史记录会保留。');
// The reset now clears product data, so require confirmation again after this change.
source=source.replaceAll('shelfie-sets-reset-skip-day','shelfie-sets-full-reset-skip-day');
fs.writeFileSync(file,source);
