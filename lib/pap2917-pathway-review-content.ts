/** Synthetic R4 content, not synced Notion or live mission definitions. */
import type {NormalizedBlock} from "./pap2917-pathway-review-contract";
type Challenge={id:string;title:string;brief:string};
type Fixed={id:string;title:string;goal:string;guide:string;checks:string[];extensions:Challenge[]};
const ext=(id:string,title:string,brief:string):Challenge=>({id,title,brief});
export const fundamentals:Fixed[]=[
 {id:"form",title:"Hình khối & tỷ lệ",goal:"Dựng hình từ khối cơ bản, kiểm tra tỷ lệ trước khi lên nét.",guide:"Chọn vật mẫu, xác định trục chính, giản lược hình thành khối rồi kiểm tra tương quan.",checks:["Xác định khối chính","Dựng đúng tỷ lệ","Tự giải thích và chỉnh sai"],extensions:[ext("form-pose","Tư thế chuyển động","Dựng một nhân vật đang nhảy hoặc xoay người, giữ trọng tâm rõ."),ext("form-world","Góc nhìn khác","Dựng cùng một vật thể ở hai góc nhìn tương phản.")]},
 {id:"light",title:"Ánh sáng & bóng đổ",goal:"Phân biệt vùng sáng, tối và bóng đổ theo một nguồn sáng.",guide:"Đặt một nguồn sáng, phân nhóm mảng sáng tối, đối chiếu hướng bóng đổ với hình khối.",checks:["Xác định nguồn sáng","Phân mảng sáng tối","Bóng đổ nhất quán"],extensions:[ext("light-drama","Ánh sáng kịch tính","Dùng ánh sáng tạo tính cách cho một nhân vật."),ext("light-story","Ánh sáng kể chuyện","Minh họa cùng một cảnh vào sáng sớm và ban đêm."),ext("light-multi","Ánh sáng đa nguồn","Vẽ một bối cảnh có hai nguồn sáng khác màu.")]},
 {id:"character",title:"Biểu cảm nhân vật",goal:"Dùng đường nét và hình dáng thể hiện cảm xúc rõ ràng.",guide:"Quan sát mắt, miệng và tư thế; dựng ba biểu cảm rồi so sánh.",checks:["Nhận diện cảm xúc","Biến đổi nét mặt","Biểu cảm nhất quán"],extensions:[ext("char-costume","Biến thể nhân vật","Thiết kế ba diện mạo cho cùng một nhân vật."),ext("char-pair","Tương tác nhân vật","Kể một tình huống bằng hai nhân vật không lời.")]},
 {id:"composition",title:"Bố cục minh họa",goal:"Sắp xếp điểm nhấn và khoảng trống để dẫn mắt.",guide:"Phác ba thumbnail, chọn bố cục có thứ bậc rõ, tinh chỉnh điểm nhấn.",checks:["Phác thumbnail","Xác định điểm nhấn","Kiểm tra cân bằng"],extensions:[ext("comp-cinema","Khung hình điện ảnh","Chuyển một minh họa thành hai góc máy khác nhau."),ext("comp-poster","Poster tự do","Thiết kế poster cho câu chuyện tự chọn.")]},
 {id:"color",title:"Hòa sắc",goal:"Phối màu chủ đạo và màu nhấn có chủ đích.",guide:"Chọn bảng màu giới hạn, thử tỷ lệ màu rồi đối chiếu tương phản.",checks:["Chọn bảng màu","Phối màu chủ đạo","Kiểm tra độ tương phản"],extensions:[ext("color-mood","Hai bầu không khí","Vẽ cùng một cảnh với hai bảng màu tạo cảm xúc khác nhau."),ext("color-limit","Giới hạn ba màu","Minh họa chỉ dùng ba màu tự chọn.")]}
];
export const majors=[
 {id:"character",title:"Character Design",short:"M1",fixed:["form","light","character"],anchor:{id:"anchor-character",title:"Thiết kế nhân vật hoàn chỉnh",goal:"Hoàn thiện một nhân vật có tỷ lệ, ánh sáng và biểu cảm nhất quán.",guide:"Chọn một nhân vật, triển khai từ phác thảo đến sản phẩm.",checks:["Tỷ lệ và hình khối","Ánh sáng nhất quán","Biểu cảm phục vụ nhân vật"]}},
 {id:"illustration",title:"Illustration",short:"M2",fixed:["form","light","composition"],anchor:{id:"anchor-illustration",title:"Minh họa kể chuyện",goal:"Tạo một minh họa có điểm nhấn, ánh sáng và bố cục rõ.",guide:"Chọn một câu chuyện, phác bố cục, hoàn thiện minh họa.",checks:["Bố cục rõ","Ánh sáng phục vụ câu chuyện","Sản phẩm truyền tải ý tưởng"]}},
 {id:"color",title:"Color & Mood",short:"M3",fixed:["light","color"],anchor:{id:"anchor-color",title:"Minh họa không gian màu",goal:"Dùng bảng màu và ánh sáng để tạo bầu không khí.",guide:"Chọn mood, phối màu thử, hoàn thiện cảnh.",checks:["Hòa sắc có chủ đích","Ánh sáng phù hợp","Thể hiện mood"]}}
];
export const electives=[ext("watercolor","Khám phá màu nước","Thử kỹ thuật loang màu theo chủ đề thiên nhiên."),ext("collage","Collage tự do","Kể chuyện bằng chất liệu giấy cắt ghép."),ext("pattern","Khám phá họa tiết","Tạo họa tiết lặp từ các hình tự chọn.")];

export function reviewLesson(id:string){
 const fixed=fundamentals.find(f=>f.id===id),anchor=majors.find(m=>m.anchor.id===id)?.anchor,elective=electives.find(e=>e.id===id);
 const assessed=fixed??anchor;
 const blocks:NormalizedBlock[]=assessed?[{id:id+"/checklist",type:"heading",level:2,text:[{text:"Checklist nhiệm vụ"}]},...assessed.checks.map((text,i)=>({id:id+"/task-"+i,type:"todo",text:[{text}]})),{id:id+"/guide",type:"heading",level:2,text:[{text:"Hướng dẫn"}]},{id:id+"/guide-text",type:"paragraph",text:[{text:assessed.guide}]},...(fixed?[{id:id+"/extension",type:"heading",level:2,text:[{text:"Mở rộng"}]},...fixed.extensions.map(e=>({id:e.id,type:"bullet",text:[{text:e.title+" — "+e.brief}]}))]:[])]:[];
 return {title:assessed?.title??elective?.title??"",goal:assessed?.goal??elective?.brief??"",guide:assessed?.guide??"",blocks};
}
