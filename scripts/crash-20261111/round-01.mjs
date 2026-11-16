const task = await taskSpace('renderer-crash-20261111');
console.log({spaceId:task.spaceId});
const page = task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets');
console.log(await page.snapshot());
