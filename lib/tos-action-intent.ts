/** PAP-3152: action intent is separate from the authoritative domain command. */
export type TosActionGate = {code:string; message:string};
export type TosActionIntent = {id:string; action:string; at:string; outcome:"PENDING"|"BLOCKED"; reason?:string};
export function planTosAction(action:string,gate:TosActionGate|undefined,id:string,at:string):TosActionIntent {
 return {id,action,at,outcome:gate?"BLOCKED":"PENDING",...(gate?{reason:gate.code}:{})};
}
export type ShiftActionState={warning?:boolean;locked:boolean;current:boolean;checkoutReady:boolean;recentlyClosed:boolean;cameraReady:boolean;assignmentReady:boolean;ambiguous:boolean};
export function shiftActionGate(state:ShiftActionState):TosActionGate|undefined {
 if(state.warning)return {code:"TIMEKEEPING_UNAVAILABLE",message:"Chưa tải được dữ liệu chấm công. Hãy tải lại trước khi thực hiện."};
 if(state.locked)return {code:"ACTION_PENDING",message:"Yêu cầu trước đang được xác minh. Vui lòng chờ, không cần bấm lại."};
 if(state.current)return state.checkoutReady?undefined:{code:"CHECKOUT_NOT_VERIFIED",message:"Chưa xác minh được quyền kết thúc ca. Hãy tải lại để kiểm tra."};
 if(state.recentlyClosed)return {code:"SHIFT_READBACK_REQUIRED",message:"Ca vừa kết thúc. Hãy tải lại để xác minh dữ liệu mới."};
 if(state.ambiguous)return {code:"ASSIGNMENT_AMBIGUOUS",message:"Có nhiều ca đang hiệu lực. Cần xác minh ca trước khi check-in."};
 if(!state.assignmentReady)return {code:"NO_ACTIVE_ASSIGNMENT",message:"Bạn chưa được phân công ca hợp lệ. Hãy gửi yêu cầu check-in ngoài lịch để quản lý duyệt."};
 if(!state.cameraReady)return {code:"CHECKIN_NOT_VERIFIED",message:"Chưa xác minh được quyền check-in. Giờ vào ca chưa được ghi nhận."};
 return undefined;
}
