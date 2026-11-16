const task=await taskSpace(54),page=task.page('p1');
console.log(await page.evaluate(()=>({options:[...document.querySelector('select[name=imageConcurrency]').options].map(o=>({text:o.text,value:o.value})),pageOverflow:document.documentElement.scrollWidth>innerWidth})));
console.log(await page.screenshot({path:'D:/电商/APP/codex/后台用户管理系统/生图并发设置.png'}));
await page.click('button[aria-label="关闭"]');await task.finish({keep:[]});
