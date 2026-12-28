// PAP-1440 isolated playback controller. It is not installed in ReceptionTv.
export type HouseAdsBoundary = {scene:"house"|"welcome"|"gift"|"farewell"|"unknown"; online:boolean; visible:boolean; enabled:boolean};
export type AdOutcome = "completed" | "interrupted" | "skipped";
export type HouseAd = {revision:number; pngBase64:string; seconds:15; expiresAtMs:number};
type Port = {
  next:()=>Promise<unknown>;
  start:(playId:string,revision:number)=>Promise<unknown>;
  finish:(playId:string,outcome:AdOutcome)=>Promise<unknown>;
  decode:(source:string)=>Promise<void>;
  show:(source:string)=>void;
  hide:()=>void;
  now:()=>number;
  id:()=>string;
  later:(ms:number,callback:()=>void)=>()=>void;
};
function offer(raw:unknown,now:number):HouseAd|null {
  if(!raw||typeof raw!=="object")return null;
  const a=(raw as {ad?:unknown}).ad;
  if(!a||typeof a!=="object")return null;
  const v=a as Partial<HouseAd>&{mime?:string};
  if(v.mime!=="image/png"||!Number.isSafeInteger(v.revision)||v.revision!<1||
     v.seconds!==15||typeof v.expiresAtMs!=="number"||!Number.isFinite(v.expiresAtMs)||
     v.expiresAtMs<now+15000||v.expiresAtMs>now+60000||
     typeof v.pngBase64!=="string"||v.pngBase64.length>2666668||
     !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(v.pngBase64))return null;
  return {revision:v.revision!,pngBase64:v.pngBase64,seconds:15,expiresAtMs:v.expiresAtMs};
}
function isNewStart(v:unknown):boolean {
  return !!v&&typeof v==="object"&&(v as {outcome?:unknown}).outcome==="started"&&
    (v as {duplicate?:unknown}).duplicate===false;
}
export class IsolatedHouseAds {
  private ready=false;
  private generation=0;
  private pending=false;
  private current:{id:string;cancel:()=>void}|null=null;
  private finishInFlight=false;
  private online=true;
  private pendingReceipt:{id:string;outcome:AdOutcome}|null=null;
  constructor(private readonly port:Port){}
  updateBoundary(boundary:HouseAdsBoundary) {
    this.online=boundary.online===true;
    this.setSafeBoundary(boundary.scene==="house"&&this.online&&boundary.visible===true&&boundary.enabled===true);
  }
  setSafeBoundary(safe:boolean) {
    if(this.ready===safe)return;
    this.ready=safe;
    if(!safe){this.generation++;this.end("interrupted");}
  }
  private async receipt(id:string,outcome:AdOutcome) {
    this.pendingReceipt={id,outcome};
    await this.flushReceipt();
  }
  private async flushReceipt() {
    const receipt=this.pendingReceipt;
    if(!receipt||!this.online||this.finishInFlight)return;
    this.finishInFlight=true;
    try{
      // Retry only identical terminal receipt; retain until confirmed. Never retry start.
      for(let i=0;i<2&&this.online;i++){
        try{const ack=await this.port.finish(receipt.id,receipt.outcome);
          if(ack&&typeof ack==="object"&&(ack as {outcome?:unknown}).outcome===receipt.outcome){this.pendingReceipt=null;break;}
        }catch{ /* retry on next connected poll */ }
      }
    }finally{this.finishInFlight=false;}
  }
  private end(outcome:AdOutcome) {
    const active=this.current;
    if(!active)return;
    this.current=null;
    active.cancel();
    this.port.hide();
    void this.receipt(active.id,outcome);
  }
  async poll(){
    if(this.pending||this.current||this.finishInFlight||!this.online)return;
    if(this.pendingReceipt){await this.flushReceipt();return;}
    if(!this.ready)return;
    const generation=this.generation;
    this.pending=true;
    let acknowledged:string|null=null;
    const valid=()=>this.ready&&this.generation===generation;
    try{
      const value=offer(await this.port.next(),this.port.now());
      if(!value||!valid())return;
      const source="data:image/png;base64,"+value.pngBase64;
      await this.port.decode(source);
      if(!valid()||this.port.now()+15000>value.expiresAtMs)return;
      const id=this.port.id();
      if(!isNewStart(await this.port.start(id,value.revision)))return;
      acknowledged=id;
      if(!valid()||this.port.now()+15000>value.expiresAtMs){
        await this.receipt(id,"interrupted");acknowledged=null;return;
      }
      this.port.show(source);
      const cancel=this.port.later(15000,()=>this.end("completed"));
      this.current={id,cancel};
      acknowledged=null;
    }catch{
      this.port.hide();
      if(acknowledged)await this.receipt(acknowledged,"skipped");
    }finally{this.pending=false;}
  }
  stop(){this.setSafeBoundary(false);}
}

// Authenticated same-origin TOS endpoint; never use a direct Core URL.
export function houseAdsApi(centerId:string,policyRef:string,fetcher:typeof fetch=fetch) {
  if(!/^[a-z0-9-]{36}$/.test(centerId)||policyRef!=="tvp2-house-ambient-"+centerId)throw Error("Invalid TV target");
  const base="/api/tos-learning/pinoria/tv-ads/house/";
  const identity={centerId,policyRef};
  async function call(action:string,body?:Record<string,unknown>){
    const query=new URLSearchParams(identity);
    const r=await fetcher(base+action+(body?"":"?"+query),{
      method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",redirect:"error",
      signal:AbortSignal.timeout(6000),
      ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify({...identity,...body})}:{})
    });
    if(!r.ok)throw Error("TV Ads request failed");
    const j:unknown=await r.json();
    if(!j||typeof j!=="object"||!("data" in j))throw Error("Invalid TV Ads response");
    return j.data;
  }
  return {
    next:()=>call("next"),
    start:(playId:string,revision:number)=>call("start",{playId,revision}),
    finish:(playId:string,outcome:AdOutcome)=>call("finish",{playId,outcome})
  };
}
