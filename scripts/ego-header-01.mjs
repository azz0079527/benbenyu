const task=await taskSpace('Shelfie compact service header 20261107'),page=task.page('p1');
console.log({spaceId:task.spaceId});
await page.goto('http://127.0.0.1:4318/#sets/60b24af6-0b7e-4421-848c-9de3d4482942');
await page.waitForSelector('.workbench-toolbar');
console.log(await page.evaluate(()=>({header:document.querySelector('.app-header').innerText,removed:!document.body.innerText.includes('让商品的每一面'),toolbar:document.querySelector('.workbench-toolbar').innerText,overflow:document.documentElement.scrollWidth>innerWidth,services:[...document.querySelectorAll('[data-service-slot]')].map(e=>e.dataset.serviceSlot),panelTop:document.querySelector('.workspace').getBoundingClientRect().top})));
console.log((await page.snapshot()).slice(0,5500));
const win=await task.cdp('Browser.getWindowForTarget',{targetId:page.targetId});
await task.cdp('Browser.setWindowBounds',{windowId:win.windowId,bounds:{windowState:'normal'}});
console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/output/planning-preview/compact-header.png'}));
