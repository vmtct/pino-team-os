import {createRequire} from 'node:module'
import {readFileSync, readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const founder = process.argv[2] === 'founder'
const component = founder ? 'founder' : 'team'
assert.equal(component,process.argv[2])
const root = founder ? 'ho' : '.'
const require = createRequire(resolve(root,'package.json'))
const {Miniflare,convertV4MiniflareOptions:adapt} = require('miniflare')
const out = process.argv[3]
const file = readdirSync(out).filter(name=>name.endsWith('.js') || name.endsWith('.mjs'))
assert.equal(file.length,1)
const scriptPath = resolve(out,file[0])
const hash = () => createHash('sha256').update(readFileSync(scriptPath)).digest('hex')
const frozen = hash()
const stage = founder?'ho.staging.pinohouse.art':'bo.staging.pinohouse.art'
const prod = founder?'ho.pinohouse.art':'bo.pinohouse.art'
const asset = '/_next/static/chunks/check.css'
const options = env => adapt({host:'127.0.0.1',port:0,workers:[{name:'driver',modules:true,script:'export default {fetch(req,env){return env.TARGET.fetch(new Request(req.headers.get("target"),{method:req.method,headers:{host:req.headers.get("testhost")},redirect:"manual"}))}}',serviceBindings:{TARGET:'candidate'},outboundService:()=>new Response(null,{status:503})},{name:'candidate',modules:true,modulesRoot:resolve(out),scriptPath,
  compatibilityDate:'2026-08-11',compatibilityFlags:['nodejs_compat'],
  bindings:env,outboundService:()=>new Response(null,{status:503}),
  serviceBindings:{ASSETS:req=>new Response(new URL(req.url).pathname===asset?'fixture':null,
    {status:new URL(req.url).pathname===asset?200:404})}}]})
const staging={...founder?{}:{BO_UI_ONLY:'enabled'},CORE_PROFILE:'pino-core-staging',APP_ENV:'staging',RELEASE_PROFILE:component+'-staging'}
const production={CORE_PROFILE:'pino-core-production',APP_ENV:'production',RELEASE_PROFILE:component+'-production',RELEASE_ADMISSION:'enabled',
  ...(founder?{HO_PRODUCTION_ADMISSION:'enabled',HO_PRODUCTION_FOUNDER_USER_IDS:'fixture'}:{})}
const mf = new Miniflare(options(staging))
async function check(host,status,path=asset,method='GET',testhost=host){
  const res=await mf.dispatchFetch('http://localhost/',{method,redirect:'manual',headers:{testhost,target:'https://'+host+path}})
  assert.equal(res.status,status,host+path)
  if(status===200) assert.equal(await res.text(),'fixture')
  else await res.body?.cancel()
}
try {
  await check(stage,200)
  await check(prod,404)
  if(!founder) {
    await mf.setOptions(options({...staging,BO_UI_ONLY:'disabled'}))
    await check(stage,404)
  }
  await mf.setOptions(options(production))
  await check(prod,200)
  await check(stage,404)
  await check(prod,404,asset,'GET',stage)
  await check('untrusted.invalid',404)
  await check(prod,404,'/api/qa/website-registration-interest','POST')
  await check(prod,404,'/api/ho/pinoria/garden/items','POST')
  if(founder) await check(prod,307,'/')
  else await check('tos.pinohouse.art',200)
  for(const env of [{...production,CORE_PROFILE:staging.CORE_PROFILE},{...production,RELEASE_ADMISSION:'disabled'},
    {...production,RELEASE_PROFILE:staging.RELEASE_PROFILE},{...production,APP_ENV:'preview'},
    {...production,HO_PILOT_FOUNDER_USER_IDS:'unexpected'},
    ...(founder?[{...production,HO_PRODUCTION_FOUNDER_USER_IDS:''}]:[])]) {
    await mf.setOptions(options(env))
    await check(prod,404)
  }
  assert.equal(hash(),frozen)
  console.log(component,'isolated ingress checks passed',frozen)
} finally {
  await mf.dispose()
}
