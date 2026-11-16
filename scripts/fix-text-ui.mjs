import {readFile,writeFile} from 'node:fs/promises';
const f=new URL('../public/app.js',import.meta.url);let s=await readFile(f,'utf8');
s=s.replace("'✧ 图片结果为原图演示排版，不执行抠图、换景或重绘。${usesTextAI(p)?'识图和方案策划会使用已配置的文本 API。':'方案使用本地规则整理。'}'","('✧ 图片结果为原图演示排版，不执行抠图、换景或重绘。'+(usesTextAI(p)?'识图和方案策划会使用已配置的文本 API。':'方案使用本地规则整理。'))");
await writeFile(f,s);
