/** PAP-3148: private Diary evidence uses the existing Core writer, never a local-only receipt. */
import type {V18bPathDiary,createV18bApiTransport} from "./tos-classroom-v18b-api";
export const DIARY_PHOTO_TYPES=["image/jpeg","image/png","image/webp"] as const;
export const MAX_DIARY_PHOTO=2*1024*1024;
type Api=Pick<ReturnType<typeof createV18bApiTransport>,"diary"|"evidence"|"uploadEvidence">;
type PhotoMime=(typeof DIARY_PHOTO_TYPES)[number];
export function validDiaryPhoto(file:Pick<File,"type"|"size">):boolean{
 return (DIARY_PHOTO_TYPES as readonly string[]).includes(file.type)&&file.size>0&&file.size<=MAX_DIARY_PHOTO;
}
export async function uploadLearnerDiaryPhotos(api:Api,diary:V18bPathDiary,scope:{centerId:string;studentId:string;runningClassId:string;teachingContextKey:string},photos:readonly File[]):Promise<number>{
 if(!photos.length)return 0;
 if(photos.length>10||photos.some(file=>!validDiaryPhoto(file)))throw new Error("Ảnh không hợp lệ.");
 const verified=await api.diary(diary.id,scope.centerId);
 if(verified.id!==diary.id||verified.centerId!==scope.centerId||verified.studentId!==scope.studentId||
    verified.runningClassId!==scope.runningClassId||verified.teachingContextKey!==scope.teachingContextKey||
    verified.status!=="REGISTERED"||verified.version!==diary.version)throw new Error("Nhật ký đã thay đổi. Kiểm tra lại trước khi lưu ảnh.");
 const confirmedIds=new Set<string>();
 for(const file of photos){
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length!==file.size)throw new Error("Không đọc được ảnh đầy đủ.");
  let raw="";for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
  const base64=btoa(raw),mimeType=file.type as PhotoMime;
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([diary.id,mimeType,base64]))));
  const key="pap3148-photo-"+Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
  const ack=await api.uploadEvidence(diary.id,{centerId:scope.centerId,mimeType,base64},key) as {id?:string;diaryId?:string;byteSize?:number;mimeType?:string};
  if(!ack?.id||ack.diaryId!==diary.id||ack.byteSize!==file.size||ack.mimeType!==mimeType)throw new Error("Core chưa xác nhận ảnh minh chứng.");
  const saved=await api.evidence(diary.id,scope.centerId);
  if(!Array.isArray(saved)||!saved.some(x=>x?.id===ack.id&&x.diaryId===diary.id&&x.mimeType===mimeType&&x.byteSize===file.size))throw new Error("Chưa đọc lại được ảnh minh chứng từ Core.");
  confirmedIds.add(ack.id);
 }
 return confirmedIds.size;
}
