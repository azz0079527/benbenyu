const task=await taskSpace(27),page=task.page('p1');
await page.reload();
await page.waitForSelector('[data-action="open-plan-drawer"]',{state:'visible'});
await page.click('[data-action="open-plan-drawer"]');
await page.waitForSelector('#plan-drawer.is-open',{state:'visible'});
console.log(await page.evaluate(()=>({title:document.title,planOpen:!!document.querySelector('#plan-drawer.is-open'),tasks:document.querySelectorAll('.plan-card').length,loaded:!document.querySelector('.loading')})));
await task.finish({keep:[]});
