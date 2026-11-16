const task=await taskSpace(9),page=task.page('p1');
await page.waitForSelector('.collapsible-plan-card');
console.log(await page.evaluate(()=>({cards:document.querySelectorAll('.collapsible-plan-card').length,collapsed:[...document.querySelectorAll('.plan-task-details')].every(p=>p.hidden),buttons:[...document.querySelectorAll('.plan-detail-toggle')].map(b=>b.textContent)})));
await page.click('.plan-detail-toggle >> nth=0');
console.log(await page.evaluate(()=>({firstExpanded:!document.querySelector('.plan-task-details').hidden,othersCollapsed:[...document.querySelectorAll('.plan-task-details')].slice(1).every(p=>p.hidden)})));
await page.click('.plan-detail-toggle >> nth=0');
console.log(await page.evaluate(()=>({collapsedAgain:[...document.querySelectorAll('.plan-task-details')].every(p=>p.hidden)})));
await task.finish({keep:[]});
