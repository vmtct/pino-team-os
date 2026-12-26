// A single short-lived read shared by Staff Home and the authorized classroom route.
import type {tosClassroomV18bApi} from "./tos-classroom-v18b-api";
type Day=ReturnType<typeof tosClassroomV18bApi.today>;
let slot:{key:string;request:Day;until:number;dispose:()=>void}|undefined;
export function prepareClassDay(user:string,center:string,date:string,start:()=>Day){
 const key=JSON.stringify([user,center,date]);
 if(!user||!center||!date||document.hidden)return;
 if(slot?.key===key&&slot.until>performance.now())return;
 slot?.dispose();
 slot=undefined;
 const request=start();
 const clear=()=>{if(slot?.request===request){slot.dispose();slot=undefined}};
 const hide=()=>{if(document.hidden)clear()};
 document.addEventListener("visibilitychange",hide);
 const timer=setTimeout(clear,5000);
 const dispose=()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",hide)};
 slot={key,request,until:performance.now()+5000,dispose};
 void request.catch(clear);
}
export function takeClassDay(user:string,center:string,date:string){
 const current=slot;
 current?.dispose();
 slot=undefined;
 return current&&current.key===JSON.stringify([user,center,date])&&current.until>performance.now()?current.request:undefined;
}
