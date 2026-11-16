const task=await taskSpace('Shelfie nonmodal picker scroll 20261107'),page=task.page('p1');
await page.goto('http://127.0.0.1:4318/#sets/1a3f4964-3f21-4f23-91ae-3978467a8001');
console.log({spaceId:task.spaceId});
console.log(await page.snapshot({scope:'full_page'}));
