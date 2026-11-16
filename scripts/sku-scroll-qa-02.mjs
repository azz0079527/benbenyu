const task=await taskSpace('sku-scroll-fix-20261111');const page=task.page('p1');
console.log(await page.evaluate(()=>['#sku-drawer','.sku-drawer-scroll','.sku-drawer .sku-panel'].map(s=>{const e=document.querySelector(s),c=getComputedStyle(e);return {s,html:e.outerHTML.slice(0,250),rect:e.getBoundingClientRect().toJSON(),display:c.display,flex:c.flex,height:c.height,children:[...e.children].map(c=>c.tagName+'.'+c.className)}})));
console.log(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].map(e=>e.href)));
