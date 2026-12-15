/** External QA harness only. Not imported by a product route or Worker.
 * Native admission must be checked by the caller on each request.
 * All Grant/Wearing state below is disposable process memory. */
import {createAsyncGiftReview,observeAsyncGiftArrival,advanceAsyncGiftScene,observeAsyncGiftCheckout,beginAsyncGiftRequest,settleAsyncGiftAdmission,settleAsyncGiftWorker,type AsyncGiftReview} from "../lib/pap2768-student-house-async-review";
import type {RuntimeAsyncGiftSeed} from "../lib/pap2768-student-house-runtime-async";
import type {GiftIntent} from "../lib/pap2768-student-house-gift";
import {projectGiftWearing} from "../lib/pap2768-student-house-wearing-projection";
import {NATIVE_GIFT_SIMULATION_PATH,type NativeGiftSimulationScope} from "../lib/pap2768-student-house-native-simulation";
import {STUDENT_HOUSE_STAGE_HOST,type StudentHouseStageSurface} from "../lib/pap2768-student-house-stage-contract";
type Admission=Readonly<{kind:"OPEN";seed:RuntimeAsyncGiftSeed;learnerName:string}>|Readonly<{kind:"CLOSED"}>|null;
type Entry={scope:NativeGiftSimulationScope;seed:RuntimeAsyncGiftSeed;review:AsyncGiftReview;acceptedAt:number|null;closed:boolean};
const keys=["actorId","staffMemberId","centerId","studentProfileId","selfId","visitId","checkedInAt"] as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const kind="STAGING_SIMULATED_REVIEW";
const exact=(a:NativeGiftSimulationScope,b:NativeGiftSimulationScope)=>keys.every(k=>k==="checkedInAt"?Date.parse(a[k])===Date.parse(b[k]):a[k]===b[k]);
export function createNativeGiftSimulationHarness(options:Readonly<{
 fixture:Omit<NativeGiftSimulationScope,"visitId"|"checkedInAt">;
 admit:(scope:NativeGiftSimulationScope,surface:StudentHouseStageSurface)=>Promise<Admission>;
 now?:()=>number;
 helloMs?:number;workerMs?:number;
 accept?:(intent:GiftIntent)=>boolean;
 workerCommit?:(intent:GiftIntent)=>boolean;
}>){
 const entries=new Map<string,Entry>();let serial=Promise.resolve();
 const now=options.now??Date.now,helloMs=options.helloMs??5200,workerMs=options.workerMs??5000;
 const reply=(status:number,data:unknown=null)=>Response.json(data,{status,headers:{"cache-control":"private, no-store"}});
 const tick=(e:Entry)=>{
  if(!e.closed&&e.review.phase==="HELLO"&&now()>=Date.parse(e.scope.checkedInAt)+helloMs)e.review=advanceAsyncGiftScene(e.review);
  if(e.acceptedAt!==null&&e.review.job?.status==="ACCEPTED"&&now()>=e.acceptedAt+workerMs)e.review=settleAsyncGiftWorker(e.review,e.review.job.sequence,options.workerCommit?.(e.review.job.intent)!==false);
 };
 const serve=async(request:Request):Promise<Response>=>{
  const u=new URL(request.url);
  if(u.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||u.pathname!==NATIVE_GIFT_SIMULATION_PATH||u.username||u.password||u.hash||u.searchParams.size!==keys.length+1||keys.some(k=>u.searchParams.getAll(k).length!==1)||u.searchParams.getAll("surface").length!==1)return reply(404);
  const surface=u.searchParams.get("surface");
  if(surface!=="STATION"&&surface!=="TV")return reply(404);
  if(request.method!=="GET"&&(request.method!=="POST"||surface!=="STATION"))return reply(405);
  const scope=Object.fromEntries(keys.map(k=>[k,u.searchParams.get(k)])) as NativeGiftSimulationScope;
  if(keys.slice(0,6).some(k=>!uuid.test(scope[k]))||!Number.isFinite(Date.parse(scope.checkedInAt))||Date.parse(scope.checkedInAt)>now()+5000||
    !Object.entries(options.fixture).every(([k,v])=>scope[k as keyof NativeGiftSimulationScope]===v))return reply(403);
  let e=entries.get(scope.visitId);
  if(e&&!exact(e.scope,scope))return reply(403);
  const a=await options.admit(scope,surface);
  if(!a)return reply(403);
  if(a.kind==="CLOSED"){
   if(e){e.closed=true;e.review=observeAsyncGiftCheckout(e.review);tick(e);}
   return reply(410);
  }
  if(e?.closed)return reply(410);
  const seed=a.seed;
  if(seed.actorId!==scope.actorId||seed.centerId!==scope.centerId||seed.studentProfileId!==scope.studentProfileId||seed.visitId!==scope.visitId||seed.wearing.selfId!==scope.selfId)return reply(403);
  if(e&&JSON.stringify(e.seed)!==JSON.stringify(seed))return reply(409);
  if(!e){
   if(entries.size>=8)return reply(409);
   const initial=createAsyncGiftReview({centerId:scope.centerId,visitId:scope.visitId,learnerName:a.learnerName,offerRevision:1,catalog:seed.catalog,owned:seed.owned,wearing:seed.wearing});
   if(!projectGiftWearing(initial.wearing,seed.media))return reply(409);
   e={scope,seed,review:observeAsyncGiftArrival(initial),acceptedAt:null,closed:false};entries.set(scope.visitId,e);
  }
  tick(e);
  if(request.method==="GET"){
   const phase=e.review.phase;
   if(phase!=="HELLO"&&phase!=="CHOICE"&&phase!=="AMBIENT")return reply(410);
   return reply(200,{kind,scope,seed:e.seed,read:{centerId:scope.centerId,visitId:scope.visitId,phase,wearing:e.review.wearing}});
  }
  const body=await request.json() as {kind?:unknown;intent?:GiftIntent};
  if(body.kind!==kind||!body.intent||Object.keys(body.intent).sort().join(",")!=="action,centerId,itemId,offerRevision,visitId")return reply(400);
  const intent=body.intent,prior=e.review;
  const next=beginAsyncGiftRequest(prior,intent);
  if(next===prior||!next.pending)return reply(409);
  const accepted=options.accept?.(next.pending.intent)!==false;
  e.review=settleAsyncGiftAdmission(next,next.pending.sequence,accepted);
  if(!accepted)return reply(409);
  if(e.review.job)e.acceptedAt=now();
  return reply(202,{kind,accepted:true,visitId:scope.visitId,offerRevision:intent.offerRevision,action:intent.action,itemId:intent.itemId});
 };
 return {handle(request:Request):Promise<Response>{
  const run=serial.then(()=>serve(request)).catch(()=>reply(409));
  serial=run.then(()=>{},()=>{});return run;
 },inspect(visitId:string){const e=entries.get(visitId);if(e)tick(e);return e?.review??null;}};
}
