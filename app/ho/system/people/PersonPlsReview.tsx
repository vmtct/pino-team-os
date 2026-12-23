"use client";
import {useState} from "react";
import {READ} from "./schema";
import type {PlsReviewState} from "./person-pls-review-model";
import {TddTable} from "@/app/components/workspace-renderer/Table";
import {DrawerFrame} from "@/app/components/workspace-renderer/DrawerFrame";
import {PropertySections} from "@/app/components/workspace-renderer/Properties";
import {TddRegistry,toLegacyModule,type FieldSchema,type ModuleSchema,type ModuleRow,type TableQuery,type AuthorizationContext} from "@/lib/workspace-schema";
import type {BoRecord} from "@/lib/bo-registration";

const common={permission:READ,readOnly:true,capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const;
const searchable={...common,capabilities:{...common.capabilities,search:true}} as const;
const filterable={...common,capabilities:{...common.capabilities,filter:true}} as const;
const eventsFields=[
 {key:"name",label:"Biên nhận",type:"text",icon:"#",width:145,...searchable},
 {key:"occurredAt",label:"Thời gian",type:"datetime",icon:"◷",width:184,...filterable,capabilities:{...filterable.capabilities,sort:true}},
 {key:"eventType",label:"Loại",type:"select",icon:"▦",width:128,options:["Nhận PLS","Dùng PLS","Hoàn PLS"],...filterable},
 {key:"source",label:"Nguồn",type:"text",icon:"Aa",width:228,...searchable},
 {key:"center",label:"Cơ sở",type:"text",icon:"Aa",width:150,...common},
 {key:"delta",label:"Biến động PLS",type:"text",icon:"#",width:130,...common},
 {key:"balanceAfter",label:"Số dư sau GD",type:"number",icon:"#",width:140,...common},
 {key:"actor",label:"Actor",type:"text",icon:"Aa",width:150,...common},
 {key:"createdAt",label:"Created Time",type:"datetime",icon:"◷",width:184,...common},
 {key:"createdBy",label:"Created By",type:"text",icon:"Aa",width:155,...common},
 {key:"updatedAt",label:"Last Modified Time",type:"datetime",icon:"◷",width:184,...common},
 {key:"updatedBy",label:"Last Modified By",type:"text",icon:"Aa",width:155,...common}
] as const satisfies readonly FieldSchema[];
type EF=typeof eventsFields;
type EventRow=ModuleRow<EF>;
const eventOrder=eventsFields.map(f=>f.key);
const eventQuery:TableQuery<EF>={search:"",filters:{logic:"AND",rules:[]},sort:{field:"occurredAt",direction:"desc"},group:null,order:eventOrder,visible:eventOrder,page:1,pageSize:8};
const eventSections=[{id:"event",label:"Giao dịch PLS",fields:["name","occurredAt","eventType","source","center","delta","balanceAfter","actor"]},{id:"audit",label:"System",fields:["createdAt","createdBy","updatedAt","updatedBy"]}] as const;
const eventRegistry=new TddRegistry();
const eventDefinition={version:1,classification:"TDD_DEFAULT",surface:"HO",key:"person-pls-events",label:"PLS Logs",group:"System",fields:eventsFields,capabilities:{read:READ},
 data:{id:"pap2170-local-synthetic-events",list:async()=>{throw Error("Local fixture only");},detail:async()=>{throw Error("Local fixture only");}},
 table:{identity:{field:"name",pinned:"left",hideable:false,reorderable:false},columns:eventOrder.map(field=>({field,visible:true})),search:{fields:["name","source"],normalization:"vi-diacritic-insensitive"},filters:{fields:["occurredAt","eventType"],mode:"flat",logic:"AND"},sort:{fields:["occurredAt"],mode:"single",nulls:"last",tieBreak:"record-id"},group:{fields:[],mode:"single"},views:{builtIn:[],saved:{kind:"local-ui"},actions:["add","apply","rename","delete","reorder"]},pagination:{sizes:[8,15,30],defaultSize:8,mode:"local-ui"},inlineEdit:{fields:[],enabled:false},interaction:{settings:["properties","grouping","filters","quick-views"],quickView:"separate-opener",keyboard:"canonical",undo:"local-ui-only"}},
 drawer:{density:"one-column",sections:eventSections,actions:[]},detail:{overview:{sections:eventSections},businessTabs:[],history:{kind:"unavailable",reason:"Giao dịch bất biến; chưa có audit bổ sung."}}
} as const satisfies ModuleSchema<EF>;
const eventSchema=eventRegistry.register(eventDefinition);
const context:AuthorizationContext={surface:"HO",authorize:p=>p===READ};
const movements=[20,20,25,-10,30,15,-20,5,15,-10,30] as const;
let balance=0;
export const eventRows:EventRow[]=movements.map((amount,i)=>{
 balance+=amount;const at=new Date(Date.UTC(2026,11,i+1,2,30)).toISOString();
 const type=amount<0?"Dùng PLS":i===7?"Hoàn PLS":"Nhận PLS";
 const receipt="PLS-"+String(i+1).padStart(3,"0");
 return {id:"PAP2170-MOCK-E"+(i+1),name:receipt,occurredAt:at,eventType:type,source:type==="Dùng PLS"?"Wish / vật phẩm QA":type==="Hoàn PLS"?"Hoàn giao dịch QA":"Hoàn thành nhiệm vụ QA",center:i===4?null:"QA Center",delta:(amount>0?"+":"")+amount,balanceAfter:balance,actor:i===4?null:"Hệ thống QA",createdAt:at,createdBy:"Hệ thống QA",updatedAt:null,updatedBy:null};
});
export type PlsReviewProjection={state:"available";rows:EventRow[]}|{state:"unknown"};
export function readReviewProjection(state:PlsReviewState):PlsReviewProjection{return state==="positive"?{state:"available",rows:eventRows}:state==="zero"?{state:"available",rows:[]}:{state:"unknown"}}
export function PersonPlsLogs({result}:{result:PlsReviewProjection}){
 const [query,setQuery]=useState(eventQuery),[selected,setSelected]=useState<EventRow|null>(null);
 if(result.state==="unknown")return <p role="status">Chưa xác minh được lịch sử PLS của Person này.</p>;
 return <section aria-label="Giao dịch PLS của Person">
  <TddTable registry={eventRegistry} schema={eventSchema} context={context} rows={result.rows} query={query} onQueryChange={setQuery} onOpen={row=>setSelected(result.rows.find(r=>r.id===row.id)??null)} status="ready"/>
  {selected&&<DrawerFrame title={String(selected.name)} path="Person · PLS Logs" onClose={()=>setSelected(null)} footer={<button type="button" className="secondary-btn" onClick={()=>setSelected(null)}>Đóng</button>}>
   <PropertySections variant="drawer" fields={toLegacyModule(eventSchema as unknown as ModuleSchema).fields} record={selected as BoRecord} sections={eventSections}/>
  </DrawerFrame>}
 </section>;
}
