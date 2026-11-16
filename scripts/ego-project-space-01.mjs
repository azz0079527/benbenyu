const task=await taskSpace('Shelfie project space creation 20261108'),page=task.page('p1');console.log({spaceId:task.spaceId});
const base='http://127.0.0.1:4318';const r=await fetch(base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'项目空间窗口验证（测试）',product:'玻璃杯',kind:'sets',mode:'demo',executionMode:'confirm'})});const p=await r.json();if(!r.ok)throw Error(p.error);
const fs=await import('node:fs/promises');await fs.writeFile('D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/project-space-fixture.json',JSON.stringify({id:p.id}));
await page.goto(base+'/#sets/'+p.id);await page.waitForSelector('[data-gallery-group="project"]');
console.log((await page.snapshot({scope:'full_page'})).slice(-2500));
await page.click('[data-gallery-group="project"]');
console.log(await page.evaluate(()=>({open:document.querySelector('#dialog').open,name:document.querySelector('#project-space-name').value,count:document.querySelector('#project-space-count').textContent})));
console.log((await page.snapshot()).slice(-2300));
