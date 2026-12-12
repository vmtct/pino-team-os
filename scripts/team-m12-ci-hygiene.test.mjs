import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {isolateCiGenerated} from './team-m12-ci-hygiene.mjs';
function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pap2724-hygiene-')),root=path.join(tmp,'source'),out=path.join(tmp,'retained');
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));fs.mkdirSync(root);
 const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe',encoding:'utf8'});
 git('init','-q');git('config','user.email','qa@example.invalid');git('config','user.name','PAP QA');fs.writeFileSync(path.join(root,'tracked.txt'),'original\n');git('add','tracked.txt');git('commit','-qm','fixture');
 return {root,out,git};
}
test('only observed generated files are moved; source becomes strictly clean',t=>{
 const {root,out,git}=fixture(t);fs.writeFileSync(path.join(root,'bun.lock'),'generated');fs.mkdirSync(path.join(root,'test-results'));fs.writeFileSync(path.join(root,'test-results','result.json'),'{}');
 assert.equal(isolateCiGenerated(root,out).moved.length,2);assert.equal(git('status','--porcelain'),'');assert.equal(fs.readFileSync(path.join(out,'bun.lock'),'utf8'),'generated');assert.equal(fs.readFileSync(path.join(out,'test-results','result.json'),'utf8'),'{}');
});
test('untracked unexpected path fails before moving anything',t=>{
 const {root,out}=fixture(t);fs.writeFileSync(path.join(root,'bun.lock'),'generated');fs.writeFileSync(path.join(root,'unknown.txt'),'unexpected');
 assert.throws(()=>isolateCiGenerated(root,out));assert.ok(fs.existsSync(path.join(root,'bun.lock')));assert.ok(!fs.existsSync(out));
});
test('tracked changes and tracked generated names fail closed',t=>{
 const {root,out,git}=fixture(t);fs.writeFileSync(path.join(root,'tracked.txt'),'changed');assert.throws(()=>isolateCiGenerated(root,out));git('checkout','--','tracked.txt');fs.writeFileSync(path.join(root,'bun.lock'),'tracked');git('add','bun.lock');git('commit','-qm','tracked lock');assert.throws(()=>isolateCiGenerated(root,out));assert.ok(!fs.existsSync(out));
});
test('clean candidate accepted; destination inside source rejected',t=>{
 const {root,out}=fixture(t);assert.throws(()=>isolateCiGenerated(root,path.join(root,'out')));assert.deepEqual(isolateCiGenerated(root,out).moved,[]);
});
