import test from 'node:test';
import assert from 'node:assert/strict';
import {readSinglePrivateModule} from './team-wave-private-provider-io.mjs';
function response(entries,entry='caller.mjs'){
 const f=new FormData();for(const [k,v] of entries)f.append(k,new Blob([v],{type:'application/javascript'}),k);
 return new Response(f,{headers:{'cf-entrypoint':entry}});
}
test('provider source readback compares actual module bytes, no UTF-8 rewriting',async()=>{const b=Buffer.from([0,255,65,13,10]);assert.deepEqual(await readSinglePrivateModule(response([['caller.mjs',b]]),'caller.mjs'),b);});
for(const [label,r] of [['entrypoint drift',()=>response([['caller.mjs','code']],'other.mjs')],['extra module',()=>response([['caller.mjs','code'],['extra.mjs','other']])],['wrong name',()=>response([['wrong.mjs','code']])],['text only',()=>new Response('text')]])test('provider source rejects '+label,async()=>assert.rejects(readSinglePrivateModule(r(),'caller.mjs')));
