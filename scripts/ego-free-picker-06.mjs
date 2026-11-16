const task=await taskSpace(2),page=task.page('p1');
console.log(await page.snapshot());
const win=await task.cdp('Browser.getWindowForTarget',{targetId:page.targetId});
await task.cdp('Browser.setWindowBounds',{windowId:win.windowId,bounds:{windowState:'normal'}});
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/free-type-picker.png'}));
