/** PianoHouse R4 synthetic legacy-pathway review. Not an AC Major or canonical runtime writer. */
export const pianoCourse={code:"PH-F07",title:"Phối Hợp 3 • Đệm hợp âm rải",topic:"PianoHouse · Rừng Thức Giấc",goal:"Phối hợp giai điệu với phần đệm hợp âm rải.",focus:"Tay trái chơi lần lượt các nốt hợp âm. Giữ giai điệu tay phải rõ khi ghép hai tay.",anchor:"D41 · ô 76–91 hoặc T41 · ô 92–107. Biểu diễn hai tay một đoạn đủ điều kiện.",coach:"Tập riêng phần đệm, giữ đều nhịp rồi ghép từng câu ngắn. Nghe lại tương quan âm lượng hai tay.",next:"F08 · Kết nối các đoạn từ L51 đến O71 và kiểm soát sắc thái.",foundation:["Đọc giai điệu","Luyện mẫu đệm"],fixed:["Luyện đoạn đầu","Luyện đoạn sau"],anchors:["D41 · Hai tay · M3","T41 · Hai tay · M4"],electives:["Biến thể sắc thái · M1","Đổi tốc độ · M2"],steps:["Đọc đúng nốt","Chơi tay phải","Chơi tay trái","Ghép hai tay","Biểu diễn liền mạch"]};
export type PianoMedia={name:string;url:string;video?:boolean};
export type PianoDiary={id:string;date:string;teacher:string;course:string;task:string;completed:boolean|null;note:string;interest:number;difficulty?:string;proof:PianoMedia[]};
export type PianoReview={active:string|null;done:string[];diaries:PianoDiary[];revision:number};
const row=(id:string,date:string,task:string,completed:boolean|null,note:string,teacher="Thảo",course="PH-F07",proof:PianoMedia[]=[]):PianoDiary=>({id,date,task,completed,note,teacher,course,interest:4,proof});
export function makePianoReview():PianoReview{return {active:pianoCourse.anchors[1],done:[...pianoCourse.foundation,...pianoCourse.fixed],revision:1,diaries:[
 row("seed-1","15/12",pianoCourse.anchors[1],false,"Đã ghép hai tay ô 92–99. Tập chậm đoạn chuyển sang ô 100.","Thảo","PH-F07",[{name:"Bản nhạc luyện tập mẫu",url:"/qa/pap2917-media/piano.jpg"}]),
 row("seed-2","12/12",pianoCourse.anchors[1],false,"Đã chơi riêng tay phải. Ôn mẫu đệm tay trái.","Linh"),
 row("seed-3","10/12",pianoCourse.fixed[1],true,"Giữ nhịp ổn định ở cuối câu."),
 row("seed-4","08/12",pianoCourse.fixed[0],true,"Đọc đúng giai điệu."),
 row("seed-5","06/12","",null,"Chủ động chơi lại phần yêu thích."),
 row("seed-6","02/12","T21 · Tay phải",true,"Giữ đúng nhịp.","Linh","PH-F06")
 ]}}
export function selectPianoReview(state:PianoReview,mission:string):PianoReview{
 if(![...pianoCourse.fixed,...pianoCourse.anchors,...pianoCourse.electives].includes(mission)||state.done.includes(mission)||pianoCourse.anchors.includes(mission)&&!pianoCourse.fixed.every(x=>state.done.includes(x)))throw Error("PH_REVIEW_SELECTION_DENIED");
 return {...state,active:mission,revision:state.revision+1};
}
export function savePianoReview(state:PianoReview,draft:{revision:number;completed:boolean;notes:string;interest:number;difficulty?:string;proof:PianoMedia[]}):PianoReview{
 if(draft.revision!==state.revision||!draft.notes.trim()||!Number.isInteger(draft.interest)||draft.interest<1||draft.interest>4||draft.interest===1&&!draft.difficulty?.trim()||draft.completed&&!state.active||draft.proof.length&&!state.active||draft.proof.some(p=>!p.url.startsWith("blob:")||!p.name.trim()))throw Error("PH_REVIEW_DIARY_DENIED");
 const task=state.active||"";const record:PianoDiary={id:"ph-review-"+state.revision,date:"Hôm nay",teacher:"GV mẫu",course:pianoCourse.code,task,completed:task?draft.completed:null,note:draft.notes.trim(),interest:draft.interest,difficulty:draft.difficulty,proof:[...draft.proof]};
 return {...state,active:draft.completed?null:state.active,done:draft.completed&&task?[...new Set([...state.done,task])]:state.done,diaries:[record,...state.diaries],revision:state.revision+1};
}
