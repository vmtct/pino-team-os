
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {prepareGreenfieldWorkerLayouts} from './team-m12-greenfield-worker-layouts.mjs';
test('reject malformed topology before any byte materialization',()=>{assert.throws(()=>prepareGreenfieldWorkerLayouts({plan:{}}),{name:'AssertionError'});});
test('reject replaced exact input before use',()=>{const plan=JSON.parse(readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url)));assert.throws(()=>prepareGreenfieldWorkerLayouts({plan,inputBytes:Buffer.from('{}')}),{name:'AssertionError'});});
