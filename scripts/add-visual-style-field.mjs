import {readFile,writeFile} from 'node:fs/promises';
const ui=new URL('../public/app.js',import.meta.url);let s=await readFile(ui,'utf8');
s=s.replace('整理名称、卖点、人群、场景和参数。','整理名称、卖点、人群、场景、参数和视觉风格。').replace('&#10;5. 具体参数">','&#10;5. 具体参数&#10;6. 视觉风格">').replace('五项商品资料已保存','六项商品资料已保存');
await writeFile(ui,s);
const test=new URL('../test/text-flow.test.mjs',import.meta.url);s=await readFile(test,'utf8');s=s.replace("'具体参数','禁止凭外观猜测'","'具体参数','视觉风格','用户选择或填写的视觉风格','禁止凭外观猜测'").replace("'5. 具体参数']","'5. 具体参数','6. 视觉风格']");
s=s.replace("assert.match(p.brief,/容量、材质和尺寸待确认/);","assert.match(p.brief,/容量、材质和尺寸待确认/);assert.ok(p.brief.endsWith('6. 视觉风格\\n'+p.style));");await writeFile(test,s);
