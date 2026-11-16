const task=await taskSpace(2),page=task.page('p1');
const r=await fetch('http://127.0.0.1:4318/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'sets',name:'自由组合交互验证（测试）',planningMode:'free',freeTypes:[],mode:'demo',textMode:'demo',style:'清晰留白',ratio:'1:1'})});
const project=await r.json();if(!r.ok)throw Error(JSON.stringify(project));
const fs=await import('node:fs/promises');await fs.writeFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/free-picker-fixture.json',JSON.stringify({id:project.id}));
await page.goto('http://127.0.0.1:4318/#sets/'+project.id);
await page.waitForSelector('[data-action="open-type-picker"]');
await page.click('[data-action="open-type-picker"]');
console.log(await page.snapshot());
