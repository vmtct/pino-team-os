/** Synthetic preview data only, never authoritative business state. Use through exact M1-B server admission or the local review fixture. */
import {academyModules,findModule} from "./content";
import type {AcademyPort,AcademySnapshot,AttemptView,ModuleCode,QuestionView,TestResult} from "./contract";
type Item=readonly [prompt:string,options:readonly string[],correct:number,topic:string];
const bank:Record<ModuleCode,readonly Item[]>={
 "FND-01":[
 ["Mục tiêu quan trọng của trải nghiệm học tại PINO?",["Tiến bộ và phát triển năng lực","Chỉ hoàn thành sản phẩm đẹp","So sánh học viên với nhau"],0,"Triết lý học tập"],
 ["Trước buổi học phát hiện thiếu dụng cụ, nhân viên nên làm gì?",["Chờ phàn nàn","Chuẩn bị hoặc báo người phụ trách","Bỏ qua"],1,"Chuẩn tác phong"],
 ["Khi việc vượt thẩm quyền, bước phù hợp?",["Tự quyết định","Giấu sự cố","Ghi nhận và báo đúng người"],2,"Bàn giao"],
 ["Được chia sẻ ảnh học viên qua kênh cá nhân khi chưa được phép?",["Có nếu thuận tiện","Không","Có nếu ảnh đẹp"],1,"Quyền riêng tư"],
 ["Học viên làm chưa tốt, nhân viên nên làm gì?",["Chê trước lớp","Chỉ so sánh điểm","Quan sát tiến bộ và hỗ trợ bước tiếp"],2,"Triết lý học tập"],
 ["Tác phong nhất quán giúp?",["Tạo niềm tin","Bỏ qua chuẩn an toàn","Thay thế đánh giá"],0,"Chuẩn tác phong"],
 ["Khi có rủi ro an toàn, ưu tiên?",["Tốc độ","An toàn và báo cáo","Kết thúc mọi việc trước"],1,"An toàn"],
 ["Thông tin học viên dùng như thế nào?",["Cho mọi người","Tùy tiện chia sẻ","Chỉ trong phạm vi cần thiết và được phép"],2,"Quyền riêng tư"],
 ["Thế nào là bàn giao tốt?",["Ghi nhận rõ và đúng người","Chuyển tiếp không thông tin","Để người khác tự đoán"],0,"Bàn giao"],
 ["Nhân viên chưa nắm chắc nghiệp vụ nên làm gì?",["Tự nhận quyền","Xin hướng dẫn và tuân thủ quy trình","Xác nhận hoàn thành thay người khác"],1,"Trách nhiệm"]
 ],
 "FND-03":[
 ["Hành trình khách hàng bắt đầu khi nào?",["Khi đóng học phí","Lần đầu tiếp xúc","Khi học xong"],1,"Lần đầu tiếp xúc"],
 ["Bước trước khi tư vấn sản phẩm?",["Hiểu nhu cầu","Chốt giá","Cam kết kết quả"],0,"Lần đầu tiếp xúc"],
 ["Có nên bảo đảm kết quả cá nhân chưa đánh giá?",["Có","Tùy giá","Không"],2,"Tư vấn"],
 ["Khi phụ huynh phản ánh, bước đầu?",["Tranh luận","Lắng nghe và ghi nhận","Tự hứa hoàn tiền"],1,"Xử lý phản ánh của khách hàng"],
 ["Khi đón học viên, ưu tiên?",["Xác minh và bàn giao đúng người","Để bé tự tìm lớp","Đổi lớp tùy ý"],0,"Đón tiếp"],
 ["Sau buổi học, phản hồi nên dựa vào?",["Suy đoán","Lời hứa","Quan sát thực tế"],2,"Phản hồi"],
 ["Tư vấn trải nghiệm học thử cần?",["Chỉ nêu khuyến mãi","Giải thích mục tiêu và quy trình","Cam kết điểm số"],1,"Trải nghiệm"],
 ["Nếu yêu cầu vượt thẩm quyền?",["Bàn giao đúng người","Tự cấp ưu đãi","Không báo ai"],0,"Xử lý phản ánh của khách hàng"],
 ["Tại mỗi điểm chạm, điều quan trọng?",["Tạo thêm thủ tục","Thông tin và bàn giao rõ ràng","Hỏi lại tất cả dữ liệu"],1,"Hành trình"],
 ["Thứ tự hành trình cơ bản?",["Phản hồi rồi tư vấn","Đăng ký rồi tìm nhu cầu","Hiểu nhu cầu, tư vấn, đón học, phản hồi"],2,"Hành trình"]
 ],
 "FND-04":[
 ["Trước thao tác TOS kiểm tra gì?",["Màu giao diện","Đúng tài khoản, cơ sở và vai trò","Tài khoản đồng nghiệp"],1,"Tài khoản"],
 ["Không có quyền phù hợp nên?",["Yêu cầu hỗ trợ theo quy trình","Mượn tài khoản","Đi tắt"],0,"Quyền truy cập"],
 ["Mở ca theo quy trình bắt đầu bằng?",["Kết ca","Tự tạo dữ liệu","Kiểm tra phân công và cơ sở"],2,"Ca Làm"],
 ["Bằng chứng chấm công vào ca bị thiếu, nên?",["Tạo ảnh giả","Báo cáo tình trạng thực tế","Xóa lịch sử"],1,"Bằng chứng"],
 ["Học viên không có trong danh sách lớp?",["Xác minh với người phụ trách","Chọn người khác","Tự sửa ngoài quyền"],0,"Lớp học"],
 ["Kết ca cần?",["Rời đi không báo","Đăng nhập bằng người khác","Bàn giao theo quy trình"],2,"Ca Làm"],
 ["Điểm kiểm tra kiến thức có tự đổi vai trò?",["Có nếu trên 80","Không","Có khi thi nhanh"],1,"Đào tạo"],
 ["Khi thấy dữ liệu ngoài phạm vi?",["Không thao tác, báo đúng người","Tải toàn bộ","Chia sẻ ra ngoài"],0,"Quyền truy cập"],
 ["Nhân viên có thể tự xác nhận chứng nhận nghiệp vụ?",["Có","Chỉ khi rảnh","Không, theo thẩm quyền được quy định"],2,"Chứng nhận"],
 ["Thông tin trong nhật ký học tập nên dựa trên?",["Quan sát và ghi nhận thực tế","Suy đoán","Điểm kiểm tra của nhân viên"],0,"Lớp học"]
 ]
};
type Mutable={completed:Partial<Record<ModuleCode,string[]>>;attempts:Partial<Record<ModuleCode,AttemptView[]>>};
type Store={getItem(k:string):string|null;setItem(k:string,v:string):void};
const KEY="PAP-2820:M1A:ACADEMY-MOCK-001:vi-v2";
function shuffle<T>(items:readonly T[],rand:()=>number){const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result}
function questions(code:ModuleCode,rand:()=>number):QuestionView[]{return shuffle(bank[code].map((q,n)=>({id:String(n),prompt:q[0],options:shuffle(q[1].map((label,j)=>({id:String(j),label})),rand)})),rand)}
export function createPreviewAcademy(store:Store,now:()=>number=Date.now,rand:()=>number=Math.random):AcademyPort{
 const load=():Mutable=>{const raw=store.getItem(KEY);if(!raw)return {completed:{},attempts:{}};const x=JSON.parse(raw);if(!x?.completed||!x?.attempts)throw Error("Dữ liệu học tập mẫu không hợp lệ");return x};
 const persist=(state:Mutable):AcademySnapshot=>{store.setItem(KEY,JSON.stringify(state));return JSON.parse(JSON.stringify(state))};
 function finalize(state:Mutable,code:ModuleCode,a:AttemptView,timedOut:boolean){
  if(a.status==="SUBMITTED")return;
  const correct=a.questions.filter(q=>a.answers[q.id]===String(bank[code][Number(q.id)][2])).length;
  const result:TestResult={score:Math.round(correct/a.questions.length*100),correct,total:a.questions.length,passed:Math.round(correct/a.questions.length*100)>=findModule(code)!.passingScore,elapsedSeconds:Math.max(0,Math.floor((Math.min(now(),a.deadlineAt)-a.startedAt)/1000)),timedOut,reviewTopics:[...new Set(a.questions.filter(q=>a.answers[q.id]!==String(bank[code][Number(q.id)][2])).map(q=>bank[code][Number(q.id)][3]))]};
  state.attempts[code]=(state.attempts[code]??[]).map(x=>x.id===a.id?{...a,status:"SUBMITTED",result}:x);
 }
 function current(){const s=load();for(const m of academyModules)for(const a of s.attempts[m.code]??[])if(a.status==="ACTIVE"&&now()>=a.deadlineAt)finalize(s,m.code,a,true);return s}
 function locate(s:Mutable,code:ModuleCode,id:string){const a=s.attempts[code]?.find(x=>x.id===id);if(!a)throw Error("Không tìm thấy lần kiểm tra");return a}
 return {
  async read(){return persist(current())},
  async completeLesson(code,lessonId){const s=current();if(!findModule(code)?.lessons.some(l=>l.id===lessonId))throw Error("Bài học không hợp lệ");s.completed[code]=[...new Set([...(s.completed[code]??[]),lessonId])];return persist(s)},
  async startTest(code){const priorActive=load().attempts[code]?.find(a=>a.status==="ACTIVE");const s=current(),m=findModule(code);if(priorActive&&now()>=priorActive.deadlineAt)return persist(s);if(!m||m.lessons.some(l=>!s.completed[code]?.includes(l.id)))throw Error("Hoàn thành bài học trước khi thi");const previous=s.attempts[code]??[];if(previous.some(a=>a.status==="ACTIVE"))return persist(s);const startedAt=now();s.attempts[code]=[...previous,{id:code+"-"+(previous.length+1),startedAt,deadlineAt:startedAt+m.testMinutes*60000,status:"ACTIVE",questions:questions(code,rand),answers:{}}];return persist(s)},
  async saveAnswer(code,id,qid,oid){const s=current(),a=locate(s,code,id);if(a.status==="SUBMITTED")return persist(s);const q=a.questions.find(x=>x.id===qid);if(!q?.options.some(o=>o.id===oid))throw Error("Câu trả lời không hợp lệ");s.attempts[code]=(s.attempts[code]??[]).map(x=>x.id===id?{...a,answers:{...a.answers,[qid]:oid}}:x);return persist(s)},
  async submit(code,id){const s=current(),a=locate(s,code,id);finalize(s,code,a,now()>=a.deadlineAt);return persist(s)}
 }
}
