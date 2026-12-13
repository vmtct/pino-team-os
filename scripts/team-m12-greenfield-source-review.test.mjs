
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {PINS,assertDraft,assertGreenfieldReviewEvent,verifyGreenfieldSourcePackage} from './team-m12-greenfield-source-review.mjs';
const input=readFileSync(new URL('./fixtures/pap2724-greenfield-input-draft.json',import.meta.url));
const runtime={event:'issues',actor:'vmtct',triggeringActor:'vmtct',attempt:'1',ref:'refs/heads/main',sha:'1'.repeat(40),checkout:'1'.repeat(40)};
const body=['scope: '+PINS.scope,'mode: greenfield-source-review-only','workflow-head: '+runtime.sha,'team-source: '+PINS.teamSource,'team-artifact: '+PINS.artifact,'core-serving-source: '+PINS.coreSource,'core-serving-version: '+PINS.coreVersion,'greenfield-input-sha256: '+PINS.input].join('\n');
const event={action:'opened',repository:{id:PINS.repositoryId,full_name:PINS.repository},sender:{login:'vmtct'},issue:{number:1,user:{login:'vmtct'},state:'open',title:PINS.title,body}};
test('exact new Greenfield source-only event',()=>{assertDraft(input);assertGreenfieldReviewEvent(event,runtime,input);assertGreenfieldReviewEvent({...event,issue:{...event.issue,body:body.replaceAll('\n','\r\n')+'\r\n'}},runtime,input)});
test('reject old CD source-review, old pilot, stale source, and authority escalation',()=>{
 for(const e of [{...event,issue:{...event.issue,title:'Team M12 protected source review'}},{...event,issue:{...event.issue,title:'[GPT] Team wave qualified private rehearsal'}},{...event,issue:{...event.issue,body:body+'\nrelease-authorized: true'}},{...event,issue:{...event.issue,body:body.replace(PINS.coreVersion,'different-version')}},{...event,sender:{login:'other'}}])assert.throws(()=>assertGreenfieldReviewEvent(e,runtime,input));
 for(const r of [{...runtime,attempt:'2'},{...runtime,ref:'refs/heads/feature'},{...runtime,checkout:'2'.repeat(40)}])assert.throws(()=>assertGreenfieldReviewEvent(event,r,input));
});
test('cannot substitute input or claim source-package receipt from metadata alone',()=>{
 assert.throws(()=>assertDraft(Buffer.from('{}')));
 assert.throws(()=>verifyGreenfieldSourcePackage({run:{id:PINS.run},artifact:{id:PINS.artifact},commit:{sha:PINS.teamSource},archive:Buffer.alloc(0),inputBytes:input}));
});
