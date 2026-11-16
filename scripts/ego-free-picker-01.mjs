const task=await taskSpace('Shelfie free direction picker 20261107');
const page=task.page('p1');
await page.goto('http://127.0.0.1:4318');
console.log({spaceId:task.spaceId});
console.log(await page.snapshot());
