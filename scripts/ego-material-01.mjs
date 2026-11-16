const task=await taskSpace('Shelfie material selection 20261107'),page=task.page('p1');
const r=await fetch('http://127.0.0.1:4318/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'sets',name:'材质回填交互验证（测试）',product:'杯子',brief:'1. 产品名称\n杯子\n\n2. 核心卖点\n紫色杯柄\n\n3. 适用人群\n建议：家用\n\n4. 期望场景\n建议：餐桌\n\n5. 具体参数\n容量：190±10ml',mode:'demo',executionMode:'confirm'})});
const p=await r.json();if(!r.ok)throw Error(JSON.stringify(p));
const fs=await import('node:fs/promises');await fs.writeFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/material-fixture.json',JSON.stringify({id:p.id}));
await page.goto('http://127.0.0.1:4318/#sets/'+p.id);
await page.waitForSelector('select[data-field="material"]');
console.log({spaceId:task.spaceId});
console.log((await page.snapshot({scope:'full_page'})).slice(0,6300));
