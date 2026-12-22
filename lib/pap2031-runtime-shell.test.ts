import {test} from 'node:test'
import assert from 'node:assert/strict'
import {duration,movie,valid,type Scene} from '../app/pinoria-tv/wish-shell/model'
const url='https://assets.pinohouse.art/'
const ranks=[3,4,3,5,3,4,4,5,3,4] as const
const scene:Scene={schemaVersion:2,eventId:'evt',centerId:'ct',region:'Verdantia',layers:[],catalog:[],
 film:{base:url+'base.mp4',endings:{3:url+'3.mp4',4:url+'4.mp4',5:url+'5.mp4'}},
 outcomes:ranks.map((rarity,i)=>({ordinal:i+1,itemId:'i'+rarity,itemRevision:1,rarity,duplicate:i!==ranks.indexOf(rarity),copyId:'cp'+i}))}
test('ordered batch allows repeated items and picks one ending',()=>{
 assert.ok(valid(scene)); assert.equal(movie(scene)?.ending,url+'5.mp4')
 assert.equal(movie({...scene,outcomes:scene.outcomes.slice(0,2)})?.ending,url+'4.mp4')
 assert.equal(movie({...scene,outcomes:scene.outcomes.slice(0,1)})?.ending,url+'3.mp4')
 assert.deepEqual(scene.outcomes.map(o=>o.rarity),ranks)
 assert.equal(duration(scene),22000+6000+4*1150+4*1800+2*3000)
})
test('scope, ordinal, count and per-copy identity',()=>{
 assert.equal(valid(scene,'other'),false)
 assert.equal(valid({...scene,outcomes:[]}),false)
 assert.equal(valid({...scene,outcomes:scene.outcomes.slice().reverse()}),false)
 assert.equal(valid({...scene,outcomes:scene.outcomes.map(o=>({...o,copyId:'same'}))}),false)
 assert.equal(valid({...scene,outcomes:[...scene.outcomes,{...scene.outcomes[0],ordinal:11,copyId:'cp10'}]}),false)
})
test('missing or unsafe movie skips to results',()=>{
 assert.equal(movie({...scene,film:undefined}),null)
 assert.equal(movie({...scene,film:{base:'https://invalid.example/base.mp4',endings:{5:url+'5.mp4'}}}),null)
 assert.equal(movie({...scene,film:{base:url+'base.mp4',endings:{3:url+'3.mp4'}}}),null)
})
