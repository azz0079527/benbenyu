const task=await taskSpace(32),page=task.page('p1');
await page.click('loc=css:button[aria-label="查看主图｜给日常那一杯换个表情"]');
console.log(await page.snapshot());
console.log({shot:await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/review-set-01.png'})});
