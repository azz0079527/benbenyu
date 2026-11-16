const task=await taskSpace(12),page=task.page('p1');
await page.click('[data-action="close-plan-drawer"]');
await page.waitForFunction(()=>[...document.querySelectorAll('.compact-batch-images img')].some(i=>i.complete&&i.naturalWidth>0));
console.log(await page.evaluate(()=>({loaded:[...document.querySelectorAll('.compact-batch-images img')].filter(i=>i.complete&&i.naturalWidth>0).length,actions:document.querySelector('.compact-batch-header').innerText})));
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/data/compact-batches-check-final.png'}));
await task.finish({keep:[]});
