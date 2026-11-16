const task=await taskSpace(7),page=task.page('p1');
await page.waitForFunction(()=>document.querySelectorAll('.results-panel img').length===4);
await page.click('.plan-drawer-tab');
await page.click('input[data-field="product"]');
await page.mouse.move(390,650);await page.mouse.wheel(0,350);
console.log(await page.evaluate(()=>({mainScroll:scrollY,open:!document.querySelector('#plan-drawer').hidden,images:document.querySelectorAll('.results-panel img').length,overflow:document.documentElement.scrollWidth>innerWidth})));
await page.evaluate(()=>window.scrollTo(0,0));
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/plan-drawer-open.png'}));
await task.finish({keep:[]});
