const task=await takeOverTaskSpace(1);
const tab=(await task.tabs()).find(t=>t.url.startsWith('http://127.0.0.1:4318/'));
const page=tab.label?task.page(tab.label):await task.adopt(tab.page);
console.log({label:page.label});
console.log(await page.evaluate(()=>({viewport:innerHeight,width:innerWidth,bodyHeight:document.documentElement.scrollHeight,scroll:scrollY,panels:[...document.querySelectorAll('.main,#content,.sets-workspace,.workspace,.form-panel,.brief-panels,.results-panel')].map(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return {cls:n.className,id:n.id,top:r.top,height:r.height,scrollHeight:n.scrollHeight,scrollTop:n.scrollTop,overflow:s.overflowY,position:s.position};})})));
await task.handOff();
