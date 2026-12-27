import test from "node:test";
import assert from "node:assert/strict";
import {defaultTable,tableRows,type BoField} from "./bo-registration";
import {statusViews} from "./bo-status-views";
const fields:BoField[]=[{type:"select",key:"status",label:"Trạng thái",icon:"",w:140,options:["Chờ duyệt","APPROVED","PENDING","Đã đăng riêng tư"]}];
test("BO quick views use only declared workflow states and preserve column and sort settings",()=>{
 const base={...defaultTable(fields),search:"old",sort:"status",hiddenGroups:["old"]};
 const views=statusViews(fields,base,["status"]);
 const rows=fields[0]!.options!.map((status,i)=>({id:String(i),name:"row",status}));
 assert.deepEqual(views.map(v=>tableRows(rows,fields,v.state).map(r=>r.id).sort()),[["0","2"],["1"]]);
 assert.equal(views[0]!.state.sort,"status");
 assert.deepEqual(views[0]!.state.visible,base.visible);
 assert.deepEqual(statusViews(fields,base,[]),[]);
 assert.deepEqual(statusViews([{...fields[0]!,options:["ACTIVE","INACTIVE"]}],base),[]);
 assert.equal(base.search,"old");
});
