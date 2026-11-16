const task=await taskSpace(19),page=task.page('p1');console.log(await page.snapshot());
await task.finish({keep:[]});
