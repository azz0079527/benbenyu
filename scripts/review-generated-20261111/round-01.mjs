const task=await taskSpace('review-generated-set-20261111');console.log({spaceId:task.spaceId});
const page=task.page('p1');await page.goto('http://127.0.0.1:4318/#sets/bd11e564-bf8c-4af8-ab44-1875d994830b');
await page.waitForSelector('[data-gallery-content]',{state:'visible'});
console.log(await page.snapshot());
