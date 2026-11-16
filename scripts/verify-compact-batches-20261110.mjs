const task=await taskSpace('shelfie-compact-batches-20261110');console.log({spaceId:task.spaceId});
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets/0c850291-0e99-48ed-ad08-6599757007b3');
await page.waitForSelector('.compact-batch');
console.log(await page.evaluate(()=>({batches:document.querySelectorAll('.compact-batch').length,firstImages:document.querySelector('.compact-batch-images').children.length,removedHeading:!document.querySelector('.form-panel>.panel-title'),scroll:getComputedStyle(document.querySelector('.compact-batch-images')).overflowX})));
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/data/compact-batches-check.png'}));
