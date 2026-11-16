import fs from 'node:fs';
const appPath=new URL('../public/app.js',import.meta.url);let app=fs.readFileSync(appPath,'utf8');
app=app.replace("配色：${d.palette}。光线：${d.lighting}","${d.visualHook?'视觉钩子：'+d.visualHook+'。':''}配色：${d.palette}。光线：${d.lighting}");fs.writeFileSync(appPath,app);
const briefPath=new URL('../lib/product-brief.mjs',import.meta.url);let brief=fs.readFileSync(briefPath,'utf8');brief=brief.replace('所有方向明确标注为创作建议，等待用户选择，不能替用户自动选中。','所有方向均为供用户选择的创作建议，不能替用户自动选中。');fs.writeFileSync(briefPath,brief);
const testPath=new URL('../test/text-flow.test.mjs',import.meta.url);let test=fs.readFileSync(testPath,'utf8');test=test.replace("reason:'突出杯身与紫色结构',palette:","reason:'突出杯身与紫色结构',visualHook:'用米白背景对比突出紫色杯柄，以侧逆光勾勒透明杯沿',palette:");test=test.replace('assert.equal(p.styleDirections.length,3);',"assert.equal(p.styleDirections.length,3);assert.match(p.styleDirections[0].visualHook,/紫色杯柄/);");fs.writeFileSync(testPath,test);
