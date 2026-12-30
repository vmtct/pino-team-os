// PAP-2624 / PAP-2733: verify the existing Quote policy/store before Team OS adopts it.
// No runtime copies, no API routes, no credentials, no production changes.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const pin='793289687904e539ed8661c9b71f72eb2dac722c';
const expected={
 'commercial-policy.mjs':'03f178c49e0a7a9d3eb89204a2c9b20dd6bb529a421bf1089f9917a73bdc578a',
 'payment-policy.js':'e2c8e8d49a40cea8fef3df7f87867efaa0486973f960a24c103d3fa548f28be0',
 'family-policy.mjs':'9a869d21f643b42ec7937b75fe64607d73c11d8d9ebdad3e19295cfa6b60d0b4',
 'family-presentation.mjs':'e6bf63de657029360c8b79b3d842eb33c792d066e4ba2374b418c3636596ef82',
 'catalogue.js':'9c6d0d13ff2c570c8c7efa3d8388dadf67b77d7c43a2b26dcaf81f0f42be9f0a',
 'family-catalogue.mjs':'abf6f7df547dc49e06fcbf346d7020a544b46adf7918ff737b29e8d8622e55e7'
};
const source=process.argv[2];
if(!source)throw Error('Usage: node scripts/qualify-quote-policy-transfer.mjs <Founder checkout>');
const git=(args,opts={})=>execFileSync('git',['-C',resolve(source),...args],opts);
assert.equal(git(['rev-parse',pin]).toString().trim(),pin);
const root=mkdtempSync(join(tmpdir(),'pino-quote-policy-'));
try {
 const archive=join(root,'pinned.tar'),out=join(root,'source');
 mkdirSync(out);
 git(['archive','--format=tar','--output='+archive,pin,'package.json','apps/quote-online','apps/quote-public']);
 execFileSync('tar',['-xf',archive,'-C',out]);
 for(const [name,digest] of Object.entries(expected)){
   const bytes=readFileSync(join(out,'apps','quote-online','canon',name));
   assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,name);
 }
 const tests=['quote-manager','family-policy','family-presentation','multiprogram-policy']
   .map(x=>'apps/quote-online/tests/'+x+'.test.mjs')
   .concat(['lifecycle','share-slug','d1-trigger-returning','create-idempotency'].map(x=>'apps/quote-public/tests/'+x+'.test.mjs'));
 execFileSync(process.execPath,['--test',...tests],{cwd:out,stdio:'inherit'});
 console.log('QUOTE_TRANSFER_QUALIFIED: exact policy hashes 6/6, revision '+pin);
} finally {rmSync(root,{recursive:true,force:true});}
