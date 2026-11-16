import {readFile,writeFile} from 'node:fs/promises';
const f=new URL('../public/app.js',import.meta.url);let s=await readFile(f,'utf8');
s=s.replace("${p.kind==='single'?field('图片类型'", "${p.kind==='single'?field('图片类型'");
s=s.replace(":field(video?'分镜数量':'套图张数',", ":(video||(!p.planningMode||p.planningMode==='smart'))?field(video?'分镜数量':'套图任务数',");
s=s.replace("value=\"${p.count}\">`)}${field('输出比例'", "value=\"${p.count}\">`):''}${field('输出比例'");
s=s.replace("`已选 ${draft.cards.filter(c=>c.selected).length} / ${draft.cards.length} 张`", "`已选 ${draft.cards.filter(c=>c.selected).length} / ${draft.cards.length} 个任务，合计 ${draft.cards.filter(c=>c.selected).reduce((n,c)=>n+(Number(c.imgNum)||1),0)} 张图片`");
s=s.replace("已选 ${draft.cards.filter(c=>c.selected).length} / ${draft.cards.length} 张", "已选 ${draft.cards.filter(c=>c.selected).length} / ${draft.cards.length} 个任务");
await writeFile(f,s);
