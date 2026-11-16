const task=await taskSpace('Shelfie duplicate upload grid 20261107'),page=task.page('p1');
console.log({spaceId:task.spaceId,url:await page.url()});
console.log((await page.snapshot({scope:'full_page'})).slice(0,14000));
