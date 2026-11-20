const task=await taskSpace('查看策略实验版页面');
console.log({space:task.spaceId});
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets-lab');
console.log(await page.snapshot());
