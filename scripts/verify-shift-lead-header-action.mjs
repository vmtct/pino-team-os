import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.PAP944_HEADER_EVIDENCE||'D:/pino-private-evidence/PAP944-Header-Action-20261230';fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const p=await b.newPage({viewport:{width:1280,height:800}});
const errors=[],writes=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push(r.url())});
const header=p.locator('[data-tos-app-header="shift-lead"]'),action=header.locator('[data-shift-phase]'),nav=p.locator('aside button'),dialog=p.locator('dialog[open]');
const shot=async name=>p.screenshot({path:out+'/'+name+'.jpg',type:'jpeg',quality:92});
try{
 await p.goto('http://127.0.0.1:13147/tos/shift-lead',{timeout:120000});await action.waitFor();
 assert.equal(await nav.count(),9);assert.equal(await p.locator('aside').getByRole('button',{name:'Checklist',exact:true}).count(),0);
 assert.equal(await action.innerText(),'Mở ca');assert.equal(await action.getAttribute('data-shift-phase'),'open');
 assert.notEqual(await action.evaluate(e=>getComputedStyle(e).animationName),'none');
 assert.equal(await header.evaluate(e=>getComputedStyle(e).position),'sticky');
 await shot('01-mo-ca');
 for(const n of await nav.all()){await n.click();assert.equal(await action.count(),1);assert.equal(await action.innerText(),'Mở ca')}
 await p.locator('aside').getByRole('button',{name:'Tổng quan ca',exact:true}).click();
 await action.click();await dialog.waitFor();assert.equal(Math.round((await dialog.boundingBox()).width),460);await shot('02-mo-ca-drawer');
 await dialog.getByRole('button',{name:'Xác nhận mở ca'}).click();assert.match(await dialog.innerText(),/Còn .* mục chưa đạt/);
 await dialog.locator('select').selectOption('ready');await dialog.getByLabel('Nhân sự mặc đúng đồng phục').check();
 await dialog.getByRole('button',{name:'Xác nhận mở ca'}).click();assert.match(await dialog.innerText(),/Đã xác nhận mở ca mẫu/);
 await dialog.getByRole('button',{name:'Đóng',exact:true}).click();
 assert.equal(await action.innerText(),'Đóng ca');assert.equal(await action.getAttribute('data-shift-phase'),'close');assert.equal(await action.evaluate(e=>getComputedStyle(e).animationName),'none');
 await shot('03-dong-ca');
 await p.locator('aside').getByRole('button',{name:'Báo giá',exact:true}).click();assert.equal(await action.innerText(),'Đóng ca');
 await action.click();await dialog.waitFor();await shot('04-dong-ca-drawer');
 await dialog.getByRole('button',{name:'Xác nhận đóng ca'}).click();assert.match(await dialog.innerText(),/Còn .* mục chưa đạt/);
 await dialog.locator('select').selectOption('ready');await dialog.getByRole('button',{name:'Xác nhận đóng ca'}).click();assert.match(await dialog.innerText(),/Đã xác nhận đóng ca mẫu/);
 await dialog.getByRole('button',{name:'Đóng',exact:true}).click();assert.equal(await action.innerText(),'Đã đóng ca');
 await p.locator('aside').getByRole('button',{name:'Tổng quan ca',exact:true}).click();
 assert.equal(await action.innerText(),'Đã đóng ca');await shot('05-da-dong-ca');
 await p.emulateMedia({reducedMotion:'reduce'});await p.reload();await action.waitFor();assert.equal(await action.evaluate(e=>getComputedStyle(e).animationName),'none');
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log('PASS persistent single header action, 9 tabs, drawer gate, mock open-to-close lifecycle, no business writes, reduced motion.');
}finally{await b.close()}
