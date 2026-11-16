const task=await taskSpace('shelfie-collapse-20261110');
console.log({spaceId:task.spaceId});
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets/ee5a062a-efb7-4708-b974-dd573937732a');
console.log(await page.snapshot());
