import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {generateM12NativeSyntheticSeed} from './team-m12-greenfield-native-seed-generator.mjs';
import {materializeM12RunTopology} from './team-m12-greenfield-run-topology.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
test('portable Core generator exact template bytes and local-only configuration',()=>{
 const testBytes=readFileSync(new URL('./fixtures/pap2724-m12-native-seed.test.ts.txt',import.meta.url));
 const config=readFileSync(new URL('./fixtures/pap2724-m12-native-seed.config.ts.txt',import.meta.url));
 assert.equal(sha(testBytes),'64def083552ed22bdf64ba79e669cf920756de14ffed660e9dd0d19908b9f70e');
 assert.equal(sha(config),'9ae30df5660d80d4e8b7475aca43a25a142a972162397b832635ec3bac12fc1c');
 assert.ok(config.toString().includes('remoteBindings:false'));assert.ok(config.toString().includes('outboundService:"pap2724-seed-deny"'));assert.ok(!config.toString().includes('D:/tmp'));
});
test('wrong Core source rejects before running fixture generator or passing cloud credentials',()=>{
 const dir=mkdtempSync(join(tmpdir(),'pino-native-seed-wrong-source-'));let calls=0;
 try{assert.throws(()=>generateM12NativeSyntheticSeed({coreCheckout:dir,env:{PATH:'fixture',CLOUDFLARE_API_TOKEN:'should-not-be-in-child-env'},spawn:(_cmd,args,options)=>{calls++;assert.equal(options.env.CLOUDFLARE_API_TOKEN,undefined);assert.ok(args.includes('rev-parse'));return {status:0,stdout:'wrong-source\n'}}}),{name:'AssertionError'});assert.equal(calls,1);}finally{rmSync(dir,{recursive:true,force:true});}
});
test('placeholder, invalid run or unverified seed cannot materialize a native run topology',()=>{for(const runId of ['1','invalid','999999999999991'])assert.throws(()=>materializeM12RunTopology({runId,seedBytes:Buffer.from('{}'),seedReceipt:{seedSha256:sha(Buffer.from('{}'))},migrations:[]}),{name:'AssertionError'});});
