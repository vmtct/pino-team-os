import test from 'node:test';
import assert from 'node:assert/strict';
import {previewCompanionLibrary} from './pap3142-companion-sync.mjs';

const sample={schema:"pinoria.companion.library.v1",version:0,library:[{id:'MAY',active:true,name:'Mây'}]};
function page(options={}){
 const calls=[];
 const rows=[{key:'may',version:0,nextVersion:1,action:options.blocked?'LOCKED':'CREATE'}];
 return {url:()=>options.url||'https://ho.staging.pinohouse.art/ho',calls,async evaluate(_,request){
   calls.push(request.operation);
   switch(request.operation){
     case 'catalog':return calls.length===1?[]:[{key:'may',version:1,status:'DRAFT',family:{name:options.mismatch?'other':'Mây',id:'MAY'}}];
     case 'preview':return {review:true,rows};
     case 'drafts':assert.deepEqual(request.body.expectedVersions,{may:0});return {review:false,rows};
     default:throw Error('unexpected request');
   }
 }};
}
test('Pi3 only reviews selected library and never publishes',async()=>{
 const p=page();
 const local=structuredClone(sample);
 const pending=await previewCompanionLibrary(p,local);
 local.library[0].name='changed';
 assert.deepEqual(p.calls,['catalog','preview']);
 assert.equal((await pending.apply()).changed,1);
 await assert.rejects(pending.apply());
 assert.deepEqual(p.calls,['catalog','preview','drafts','catalog']);
});
test('Pi3 rejects private state, wrong environment, locked items and divergent readback',async()=>{
 const p=page({blocked:true});
 await assert.rejects(previewCompanionLibrary(p,{...sample,instances:[]}));
 await assert.rejects(previewCompanionLibrary(page({url:'https://ho.pinohouse.art'}),sample));
 assert.equal(p.calls.length,0);
 const blocked=await previewCompanionLibrary(p,sample);
 blocked.rows[0].action='CREATE';
 await assert.rejects(blocked.apply());
 assert.deepEqual(p.calls,['catalog','preview']);
 await assert.rejects((await previewCompanionLibrary(page({mismatch:true}),sample)).apply(),/readback/);
});
