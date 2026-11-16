const task=await taskSpace('Shelfie plan drawer 20261107'),page=task.page('p1');
console.log({spaceId:task.spaceId});
const base='http://127.0.0.1:4318';
const response=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'策划侧栏交互验证（测试）',kind:'sets',assetIds:['sample-product'],product:'示例杯',brief:'原创示例插画',mode:'demo',executionMode:'confirm',mainCount:1,detailCount:3})});
const p=await response.json();if(!response.ok)throw Error(p.error);
const fs=await import('node:fs/promises');await fs.writeFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/drawer-fixture.json',JSON.stringify({id:p.id}));
await page.goto(base+'/#sets/'+p.id);
await page.waitForSelector('.results-panel');
console.log((await page.snapshot({scope:'full_page'})).slice(-6000));
