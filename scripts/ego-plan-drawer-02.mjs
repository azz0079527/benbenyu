const task=await taskSpace(7),page=task.page('p1');
await page.click('[data-action="plan"]');
await page.waitForFunction(()=>document.querySelectorAll('#plan-drawer .plan-card').length===4&&!document.querySelector('[data-action="plan"]').disabled);
console.log(await page.evaluate(()=>({open:!document.querySelector('#plan-drawer').hidden,modal:document.querySelector('#plan-drawer').getAttribute('aria-modal'),tasksInMain:document.querySelectorAll('.results-panel .plan-card').length,cards:document.querySelectorAll('#plan-drawer .plan-card').length,bodyOverflow:getComputedStyle(document.body).overflowY})));
console.log((await page.snapshot()).slice(-5000));
