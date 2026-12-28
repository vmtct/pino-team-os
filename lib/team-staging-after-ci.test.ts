import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const yaml=readFileSync(".github/workflows/team-staging-after-ci.yml","utf8");
const script=yaml.split("<<'NODE'\n")[1].split("\n          NODE")[0];
const SHA="a".repeat(40), repo="vmtct/pino-team-os";
const good={path:".github/workflows/pr-validation.yml",head_repository:{full_name:repo},
 head_branch:"main",head_sha:SHA,event:"push",status:"completed",conclusion:"success"};
async function simulate(change={},main=SHA,prior:object[]=[]){
 const posts:unknown[]=[];
 const fetch=async(url:string,options:{body?:string})=>{
  if(options.body)posts.push([url,JSON.parse(options.body)]);
  return {ok:true,json:async()=>url.endsWith("/runs/123")?{...good,...change}:
    url.endsWith("/commits/main")?{sha:main}:{workflow_runs:prior}};
 };
 await runInNewContext("(async()=>{"+script+"})()",{process:{env:{SHA,RUN_ID:"123",GITHUB_REPOSITORY:repo}},fetch,console});
 return posts;
}
test("Team auto CD dispatches only guarded staging with exact main and CI identity",async()=>{
 assert.doesNotMatch(yaml,/checkout@|secrets\.|wrangler|production/i);
 assert.match(yaml,/workflow_run:\s+workflows: \["PR Validation"\]\s+branches: \[main\]\s+types: \[completed\]/);
 for(const event of ["push","workflow_dispatch"])assert.deepEqual(await simulate({event}),[
  ["https://api.github.com/repos/"+repo+"/actions/workflows/candidate-staging-deploy.yml/dispatches",
   {ref:"main",inputs:{source_sha:SHA,validation_run_id:"123"}}]]);
});
test("Reject wrong origin, failed, incomplete and mismatched runs",async()=>{
 for(const change of [{event:"pull_request"},{head_repository:{full_name:"fork/team"}},{path:"other"},
  {head_sha:"other"},{head_branch:"other"},{status:"queued"},{conclusion:"failure"}])
  await assert.rejects(simulate(change),/no longer eligible/);
});
test("Skip superseded main, active deploys and successful reruns",async()=>{
 assert.deepEqual(await simulate({},"new"),[]);
 for(const status of ["queued","in_progress","completed"])
  assert.deepEqual(await simulate({},SHA,[{head_sha:SHA,status,conclusion:"success"}]),[]);
});
