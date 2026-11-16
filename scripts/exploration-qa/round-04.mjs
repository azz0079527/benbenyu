const task=await taskSpace(31),page=task.page('p1');
await page.click('text="查看上一轮方案"');
await page.waitForFunction(()=>!document.querySelector('.exploration-note'));
await page.click('a[aria-label="作品与任务"]');
await page.waitForSelector('.project-list',{state:'visible'});
console.log(await page.evaluate(()=>({url:location.href,savedPlans:document.body.textContent.includes('已保存的探索方案 · 尚未出图'),projects:document.querySelectorAll('.project-row').length})));
await task.finish({keep:[]});
