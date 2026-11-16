const task=await taskSpace(54),page=task.page('p1');await page.click('@26');console.log(await page.snapshot());
