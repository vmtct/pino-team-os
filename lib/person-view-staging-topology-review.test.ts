import {test} from "node:test";
import assert from "node:assert/strict";
import {reviewStagingPersonViewTopology as review} from "./person-view-staging-topology-review";
const service="synthetic-person-view-staging";
const ho={hostname:"ho.staging.pinohouse.art",service:"pino-team-os-staging",enabled:true};
const proposal={
  BO:{origin:"https://synthetic-bo-support.staging.pinohouse.art",service},
  TOS:{origin:"https://synthetic-tos-support.staging.pinohouse.art",service},
  PINER:{origin:"https://synthetic-piner-support.staging.pinohouse.art",service},
};
const rows=[ho,...Object.values(proposal).map(p=>({hostname:new URL(p.origin).hostname,service:p.service,enabled:true}))];
test("PAP-2454 exact synthetic separate target custom-domain metadata matches without admitting runtime",()=>{
  assert.deepEqual(review("staging",proposal,rows),{status:"METADATA_MATCH_ONLY"});
});
test("PAP-2454 actual ordinary application topology is not isolated support proof",()=>{
  const ordinary=[
    ho,
    {hostname:"bo.staging.pinohouse.art",service:"pino-team-os-staging",enabled:true},
    {hostname:"tos.staging.pinohouse.art",service:"pino-team-os-staging",enabled:true},
    {hostname:"app.staging.pinohouse.art",service:"piner-app-shell-staging",enabled:true},
  ];
  assert.equal(review("staging",proposal,ordinary).status,"NOT_VERIFIED");
  assert.equal(review("staging",{
    BO:{origin:"https://bo.staging.pinohouse.art",service:"pino-team-os-staging"},
    TOS:{origin:"https://tos.staging.pinohouse.art",service:"pino-team-os-staging"},
    PINER:{origin:"https://app.staging.pinohouse.art",service:"piner-app-shell-staging"},
  },ordinary).status,"NOT_VERIFIED");
});
test("PAP-2454 no missing, disabled, duplicate or conflicting domain metadata",()=>{
  for(const altered of [rows.slice(0,3),rows.slice(1),[...rows,rows[1]],[...rows,{...rows[1],hostname:rows[1].hostname.toUpperCase()}],rows.map((r,i)=>i===1?{...r,enabled:false}:r),rows.map((r,i)=>i===1?{...r,service:"other-staging"}:r)]){
    assert.equal(review("staging",proposal,altered).status,"NOT_VERIFIED");
  }
});
test("PAP-2454 no Production, aliases, duplicate targets or noncanonical origins",()=>{
  for(const environment of ["production","development",""])assert.equal(review(environment,proposal,rows).status,"NOT_VERIFIED");
  for(const origin of ["http://synthetic-bo-support.staging.pinohouse.art","https://synthetic-bo-support.staging.pinohouse.art:443","https://synthetic-bo-support.staging.pinohouse.art/","https://synthetic-bo-support.staging.pinohouse.art.","https://synthetic-bo-support.pinohouse.art","https://synthetic-bo-support.staging.pinohouse.art.example.invalid",proposal.TOS.origin]){
    assert.equal(review("staging",{...proposal,BO:{origin,service}},rows).status,"NOT_VERIFIED");
  }
  assert.equal(review("staging",{...proposal,BO:{...proposal.BO,service:"pino-core"}},rows).status,"NOT_VERIFIED");
});

test("PAP-2454 malformed supplied inventory fails closed instead of throwing",()=>{
  for(const malformed of [null,{}, {hostname:1,service,enabled:true},{hostname:"unknown",service:null,enabled:true},{hostname:"unknown",service,enabled:"true"}]){
    assert.equal(review("staging",proposal,[...rows,malformed] as unknown as typeof rows).status,"NOT_VERIFIED");
  }
});
