const task=await taskSpace(32),page=task.page('p1');
await page.waitForFunction(()=>[...document.querySelectorAll('#dialog img')].every(i=>i.complete&&i.naturalWidth>0));
console.log({shot:await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/review-set-05.png'})});
await page.click('#dialog button[aria-label="查看主图｜早餐之后的果汁时刻"]');
await page.waitForFunction(()=>[...document.querySelectorAll('#dialog img')].every(i=>i.complete&&i.naturalWidth>0));
console.log({shot:await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/review-set-02.png'})});
