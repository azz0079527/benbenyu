const task=await taskSpace('4318策略实验版接入检查');
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets-lab');
console.log({spaceId:task.spaceId,page:page.label});
console.log(await page.snapshot());
