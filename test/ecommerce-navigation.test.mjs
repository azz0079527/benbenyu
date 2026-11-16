import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('二级导航收起后，点击电商模块重新展开，重复点击保持展开',async()=>{
  const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
  const listeners=[],classes=new Set(),button={title:'',attrs:{},firstElementChild:{textContent:''},setAttribute(k,v){this.attrs[k]=v;}};
  const app={classList:{toggle(name,on){on?classes.add(name):classes.delete(name);}}};
  const context=vm.createContext({document:{addEventListener(type,fn){if(type==='click')listeners.push(fn);},querySelector(q){return q==='#app'?app:q==='.ecommerce-collapse'?button:null;}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},console,performance,crypto:globalThis.crypto});
  vm.runInContext(source,context);
  // Select the navigation handler directly; unrelated UI listeners may follow it.
  const navigationListener=listeners.find(fn=>fn.toString().includes('setEcommerceCollapsed'));
  const click=selector=>navigationListener({target:{closest(q){return q===selector?{}:null;}}});
  click('[data-action="toggle-ecommerce"]');
  assert.equal(vm.runInContext('ecommerceCollapsed',context),true);
  assert.ok(classes.has('ecommerce-collapsed'));
  assert.equal(button.attrs['aria-expanded'],'false');
  click('.ecommerce-parent');
  assert.equal(vm.runInContext('ecommerceCollapsed',context),false);
  assert.ok(!classes.has('ecommerce-collapsed'));
  assert.equal(button.attrs['aria-expanded'],'true');
  assert.equal(button.title,'收起导航');
  assert.equal(button.firstElementChild.textContent,'‹');
  click('.ecommerce-parent');
  assert.equal(vm.runInContext('ecommerceCollapsed',context),false);
});
