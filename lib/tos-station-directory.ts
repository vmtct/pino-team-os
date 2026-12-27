import type { OpsGuest } from "./tos-ops-v4-view-model";
import type { ReceptionDayReadModel } from "./tos-reception-day-api";

function fold(s:string) {
 return s.trim().toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/\s+/g," ");
}
export function stationGuests(guests:OpsGuest[],query:string){
 const term=fold(query);
 return term?guests.filter(g=>fold(g.name+" "+g.className+" "+g.room).includes(term)):guests;
}
export function stationRosterWarning(day:Pick<ReceptionDayReadModel,"unresolvedRegistrations"|"hasRosterConflict">){
 return [day.unresolvedRegistrations>0?"Có "+day.unresolvedRegistrations+" đăng ký chưa khớp học viên.":"",day.hasRosterConflict?"Danh sách lớp có thông tin chưa khớp. Hãy đối chiếu với Tiếp Tân.":""].filter(Boolean).join(" ");
}
