"use client";
/** PAP-2492: native underline fields in isolated M1 approved Staff only. */
import {useState} from "react";
import {BoProperties} from "@/app/bo/components/BoProperties";
import type {StaffAssignmentM1Fixture} from "./staff-assignment-m1-fixture";
export function StaffAssignmentFields({fixture,recordId,centerId,onSaved}:{fixture:StaffAssignmentM1Fixture;recordId:string;centerId:string;onSaved?:()=>void}){
 const [state,setState]=useState(()=>fixture.read(recordId,centerId));
 const [error,setError]=useState("");
 function commit(roleId:string,scopeKey:string){
  try{
   const current=state.snapshot.assignments[0]!;
   const next=fixture.replace({staffId:recordId,centerId,accountId:state.snapshot.accountId!,assignmentId:current.id,expectedVersion:state.snapshot.revision,roleId,scopeKey});
   setState(next);setError("");onSaved?.();
  }catch(e){setError(e instanceof Error?e.message:"Không thể điều chỉnh phân công");}
 }
 const direct={className:"pds-direct-field","data-pds-appearance":"underline"};
 return <section aria-label="Phân công quyền truy cập mẫu" data-staff-assignment-m1>
  <div className="v24-section-heading"><h4>Vai trò và phạm vi</h4></div>
  <BoProperties authority items={[
   {key:"role",label:"Vai trò",value:<div data-tdd-direct-field="role" data-pino-ds="bo"><select {...direct} aria-label="Vai trò" value={state.roleId} onChange={e=>commit(e.target.value,state.scopeKey)}>{fixture.roles.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></div>},
   {key:"scope",label:"Phạm vi",value:<div data-tdd-direct-field="scope" data-pino-ds="bo"><select {...direct} aria-label="Phạm vi" value={state.scopeKey} onChange={e=>commit(state.roleId,e.target.value)}>{fixture.options.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></div>}
  ]}/>
  {error&&<p role="alert">{error}</p>}
  <p className="settings-hint">Phân công mẫu M1 · Không cấp quyền thật hoặc thay đổi cơ sở làm việc.</p>
 </section>;
}
