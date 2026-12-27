import type {LessonRef,LessonReaderSource} from "../app/components/tos-vnext/LessonReader";
export function lessonHandoff(){
 let slot:{key:string;promise:ReturnType<LessonReaderSource>;end:number;clear:()=>void;claim:(signal?:AbortSignal)=>void}|undefined;
 const reset=()=>slot?.clear();
 function start(ref:LessonRef,version:number,source:LessonReaderSource){
  if(slot?.key===JSON.stringify([ref,version])&&slot.end>performance.now()&&!document.hidden)return;
  reset();
  if(document.hidden||!ref.assignmentId)return;
  const controller=new AbortController();
  const key=JSON.stringify([ref,version]);
  const promise=source(ref,controller.signal).catch(()=>null);
  const hide=()=>{if(document.hidden)clear()};
  const clear=()=>{
   clearTimeout(timer);
   document.removeEventListener("visibilitychange",hide);
   if(slot?.promise===promise)slot=undefined;
   controller.abort();
  };
  const timer=setTimeout(clear,5000);
  document.addEventListener("visibilitychange",hide);
  const claim=(signal?:AbortSignal)=>{
   clearTimeout(timer);
   document.removeEventListener("visibilitychange",hide);
   if(signal?.aborted)controller.abort();
   else signal?.addEventListener("abort",()=>controller.abort(),{once:true});
  };
  slot={key,promise,end:performance.now()+5000,clear,claim};
  void promise.then(doc=>{if(!doc)clear()});
 }
 function take(ref:LessonRef,version:number,signal?:AbortSignal){
  const current=slot;
  if(!current)return;
  if(current.key!==JSON.stringify([ref,version])||document.hidden||performance.now()>=current.end){reset();return}
  slot=undefined;
  current.claim(signal);
  return current.promise;
 }
 return {start,take,reset};
}
