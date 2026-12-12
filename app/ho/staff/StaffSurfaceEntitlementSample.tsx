"use client";
import type {Snapshot,RoleChoice} from "./staff-access-presentation-model";
import {bindStaffEntitlementSample} from "./staff-v2-local-entitlement-fixture";
import {SurfaceEntitlementPreview} from "./StaffSurfaceEntitlementPreview";
export function NativeStaffEntitlementSample({snapshot,roles}:{snapshot:Snapshot;roles:readonly RoleChoice[]}){
 const bound=bindStaffEntitlementSample(snapshot,roles);
 if(!bound)return <p role="status" data-pap2676-local-hold>PLT-ACCESS-V2: tài khoản chưa thuộc fixture được chỉ định hoặc đang được bảo vệ. Không chỉnh sửa quyền.</p>;
 return <div data-pap2676-local-preview><p>Quyền V2 giả định ban đầu trống. Không suy ra từ vai trò V1 hay liên kết cơ sở.</p>
  <SurfaceEntitlementPreview key={bound.fixture.subjectId+":"+bound.fixture.revision} fixture={bound.fixture} projection={bound.projection} at={bound.at}/></div>;
}
