const task=await taskSpace('verify-admin-image-concurrency-20261112');
console.log({spaceId:task.spaceId});
const page=task.page('p1');await page.goto('http://127.0.0.1:4318/admin#users');console.log(await page.snapshot());
