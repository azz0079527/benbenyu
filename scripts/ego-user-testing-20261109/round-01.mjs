const task = await taskSpace('Shelfie user testing 20261109');
const page = task.page('p1');
console.log({ spaceId: task.spaceId });
await page.goto('http://127.0.0.1:4318/');
console.log((await page.snapshot()).slice(0, 3500));
await task.handOff();
