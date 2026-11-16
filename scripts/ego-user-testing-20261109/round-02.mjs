import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const state = await (await fetch('http://127.0.0.1:4318/api/state')).json();
const catalog = state.config.outputTypes;
assert.equal(new Set(catalog.map(t=>t.id)).size,catalog.length);
assert.equal(catalog.filter(t=>t.group==='conversion').length,25);
assert.equal(catalog.filter(t=>t.group==='trust').length,7);
assert.equal(catalog.filter(t=>t.group==='marketing').length,2);
const source=fs.readFileSync('D:/电商/APP/chatGPT/shiguang-studio/public/app.js','utf8');
const context=vm.createContext({state,pickerItems:[],esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')});
vm.runInContext(source.split('\n').find(l=>l.startsWith('function typePicker()')),context);
const html=vm.runInContext('typePicker()',context);
const task=await takeOverTaskSpace(2);
const page=await task.newPage();
try {
 await page.goto('http://127.0.0.1:4318/');
 await page.evaluate(html=>{document.body.innerHTML='<div id="type-picker">'+html+'</div>';},html);
 const result=await page.evaluate(()=>({count:document.querySelectorAll('.type-catalog-option').length,selected:document.querySelectorAll('.type-catalog-option.selected').length,groups:[...document.querySelectorAll('.type-catalog-group>h3')].map(n=>n.textContent)}));
 assert.equal(result.count,catalog.length);
 assert.equal(result.selected,0);
 console.log(result);
 console.log(await page.screenshot({path:'D:/电商/APP/chatGPT/shiguang-studio/scripts/ego-user-testing-20261109/catalog.png'}));
} finally {
 await page.close();
 await task.handOff();
}
