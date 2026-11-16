import {readFile,writeFile} from 'node:fs/promises';
const f=new URL('../test/text-flow.test.mjs',import.meta.url);let s=await readFile(f,'utf8');
s=s.replace("{product:'测试杯',brief:'透明杯身，紫色杯柄。容量待确认。',style:'柔和侧光与留白'}","{product:'测试杯',sellingPoints:'透明杯身，紫色杯柄',audience:'建议：关注餐桌搭配的人群',scenarios:'建议：聚会餐桌',specs:'容量、材质和尺寸待确认',style:'柔和侧光与留白'}");
s=s.replace("assert.equal(p.product,'测试杯');","assert.equal(p.product,'测试杯');for(const label of ['1. 产品名称','2. 核心卖点','3. 适用人群','4. 期望场景','5. 具体参数'])assert.ok(p.brief.includes(label));assert.match(p.brief,/容量、材质和尺寸待确认/);");
s=s.replace("const data=prompt.includes", "if(!prompt.includes('输出 {\"cards\"')){for(const key of ['产品名称','核心卖点','适用人群','期望场景','具体参数','禁止凭外观猜测','目标市场'])assert.ok(prompt.includes(key));}const data=prompt.includes");
await writeFile(f,s);
