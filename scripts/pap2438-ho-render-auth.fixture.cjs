// Executes the actual request wrapper against the installed React RSC renderer.
// Replace only the request inputs and canonical authorizer; no network is used.
const assert = require("node:assert/strict");
const { AsyncLocalStorage } = require("node:async_hooks");
const { readFileSync } = require("node:fs");
const { PassThrough } = require("node:stream");
const { setImmediate: nextTurn } = require("node:timers/promises");
const { runInNewContext } = require("node:vm");
const React = require("react");
const { renderToPipeableStream } = require("next/dist/compiled/react-server-dom-webpack/server.node");
const ts = require("typescript");

const activeRequest = new AsyncLocalStorage();
const calls = [];
const dependencies = {
  react: React,
  "next/headers": {headers: async () => new Headers({"x-test-marker":activeRequest.getStore().marker})},
  "@opennextjs/cloudflare": {getCloudflareContext: async ({async: asynchronous}) => {
    assert.equal(asynchronous,true);
    return {env:activeRequest.getStore()};
  }},
  "./ho-auth": {authorizeHoShell: async (headers, env) => {
    assert.equal(headers.get("x-test-marker"),env.marker);
    calls.push(env.marker);
    await nextTurn();
    if (!env.allowed) throw new Error("synthetic denial");
    return "admitted:"+env.marker;
  }},
};
const code = readFileSync("lib/ho-render-auth.server.ts","utf8");
const compiled = ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const moduleExports = {};
runInNewContext(compiled,{exports:moduleExports,Headers,require(name){
  assert.ok(Object.hasOwn(dependencies,name),"unexpected wrapper dependency: "+name);
  return dependencies[name];
}});
const {authorizeHoShellForRender} = moduleExports;
const Boundary = async () => React.createElement("span",null,await authorizeHoShellForRender());

function render(marker, allowed, count=2) {
  return activeRequest.run({marker,allowed},()=>new Promise((resolve,reject)=>{
    const out=new PassThrough();
    let data="", errors=0;
    out.on("data",chunk=>{data+=chunk;});
    out.on("error",reject);
    out.on("end",()=>resolve({data,errors}));
    const tree=React.createElement(React.Fragment,null,...Array.from({length:count},()=>React.createElement(Boundary)));
    renderToPipeableStream(tree,{}, {onError(){errors++;return "synthetic-denial";}}).pipe(out);
  }));
}

async function main(){
  const [a,b]=await Promise.all([render("first",true),render("second",true)]);
  assert.equal(a.errors,0);
  assert.equal(b.errors,0);
  assert.match(a.data,/admitted:first/);
  assert.doesNotMatch(a.data,/admitted:second/);
  assert.match(b.data,/admitted:second/);
  assert.doesNotMatch(b.data,/admitted:first/);
  assert.deepEqual([...calls].sort(),["first","second"]);
  const denied=await render("first",false);
  assert.equal(denied.errors,2);
  assert.doesNotMatch(denied.data,/admitted:/);
  const alone=await render("page-only",true,1);
  assert.equal(alone.errors,0);
  assert.match(alone.data,/admitted:page-only/);
  assert.deepEqual([...calls].sort(),["first","first","page-only","second"]);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
