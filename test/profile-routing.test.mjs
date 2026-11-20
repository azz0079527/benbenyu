import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('my source and served bundle retain profile and subaccount routes',()=>{
 const root=new URL('../public/',import.meta.url),source=fs.readFileSync(new URL('my.js',root),'utf8'),app=fs.readFileSync(new URL('app.js',root),'utf8');
 assert.ok(app.includes('/* MY MODULE START */\n(()=>{\n'+source+'\n})();\n/* MY MODULE END */'),'served bundle must match the maintained my source');
 assert.ok(source.includes("if(s==='profile')return globalThis.ShelfieProfile.render()"));
 assert.ok(source.includes("if(s==='accounts')return globalThis.ShelfieSubaccounts.render("));
 assert.ok(source.includes('await globalThis.ShelfieSubaccounts.mount('));
 assert.ok(!source.includes('my-account-panel'),'old profile panel must not return');
 const auth=fs.readFileSync(new URL('auth.js',root),'utf8');assert.ok(auth.includes('globalThis.ShelfieProfile={render:profileRender}'));
});
