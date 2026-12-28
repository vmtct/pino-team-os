import test from 'node:test';
import assert from 'node:assert/strict';
import {project,states} from '../app/bo/training-results/model';
test('30 modules, multiple attempts and authoritative pass flags',()=>{
 const rows=project({staff:[{staff:'a',name:'A'},{staff:'b',name:'B'}],modules:Array.from({length:30},(_,i)=>({trainingTag:i===29?{key:'se'}:i===0?{key:'tr'}:null,code:String(i),title:'Module '+i,total:10})),results:[{staff:'b',code:'29',day:1,pos:10,testing:false,attempts:[{score:90,passed:false,at:1},{score:70,passed:true,at:2}]}]})
 assert.equal(rows.length,60)
 assert.equal(rows.filter(r=>r.trainingTag?.key==='se').length,2)
 assert.equal(rows[0].trainingTag?.key,'tr')
 assert.equal(rows[59].row.id,'b~29')
 assert.equal(new Set(rows.map(r=>r.row.id)).size,60)
 assert.equal(states[rows[59].status],'Đã đạt')
 assert.equal(rows[59].latest,70)
 assert.equal(rows[29].attempts.length,0)
})
