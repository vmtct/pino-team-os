
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createM12HostedArtifactReader,loadM12ExactArtifacts,M12_ARTIFACT_PINS} from './team-m12-greenfield-hosted-inputs.mjs';
const inputBytes=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
const env={GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1',GITHUB_ACTOR:'vmtct',GITHUB_TRIGGERING_ACTOR:'vmtct',PINO_M12_PROTECTED_ENVIRONMENT:'g5-team-private-rehearsal',GITHUB_RUN_ID:'999999999999991',GH_TOKEN:'fixture-native-team-token-only',CORE_RELEASE_GH_TOKEN:'fixture-native-core-token-only',PINO_M12_DISPOSABLE_WRITER_TOKEN:'must-never-enter-gh'};
test('hosted input reader limits exact endpoint and chooses isolated read credential',()=>{
 const trace=[];const read=createM12HostedArtifactReader({env,spawn:(cmd,args,o)=>{assert.equal(cmd,'gh');assert.deepEqual(args.slice(0,5),['api','--hostname','github.com','--method','GET']);assert.equal(o.env.PINO_M12_DISPOSABLE_WRITER_TOKEN,undefined);assert.equal(o.env.CORE_RELEASE_GH_TOKEN,undefined);trace.push(o.env.GH_TOKEN);return {status:0,stdout:Buffer.from('{}')}}});
 assert.throws(()=>read('repos/vmtct/pino-core/actions/artifacts/1/zip'));assert.throws(()=>read('repos/vmtct/pino-team-os/issues'));
 read('repos/vmtct/pino-team-os/actions/artifacts/16608921188/zip');read('repos/vmtct/pino-core/actions/artifacts/'+M12_ARTIFACT_PINS.producer.artifact+'/zip');
 assert.deepEqual(trace,[env.GH_TOKEN,env.CORE_RELEASE_GH_TOKEN]);
});
test('unexpected source metadata cannot read any archive',()=>{let calls=0;assert.throws(()=>loadM12ExactArtifacts({inputBytes,read:p=>{calls++;assert.ok(!p.endsWith('/zip'));return Buffer.from('{}')}}));assert.equal(calls,3);});
test('provider refusal has one read attempt and no transport fallback',()=>{let calls=0;const read=createM12HostedArtifactReader({env,spawn:()=>{calls++;return {status:1,stdout:Buffer.from('')}}});assert.throws(()=>read('repos/vmtct/pino-team-os/actions/runs/48954478168'),/M12_PINNED_ARTIFACT_READ_STOP/);assert.equal(calls,1);});
