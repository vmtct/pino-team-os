import type {AnonymousAdapter, PinerRoute, Program} from "./adapter.mjs";
type DisplayPerson = {id:string; code:string; displayName:string; givenName?:string};
type ReviewImage = {title:string; image:string};
type ReviewWard = {name:string; slot:string; image:string};
type StaticReviewOptions = {
  memberChrome:{students:readonly {id:string; label:string; program?:string}[]; selectedId:string | null; studentState:"ready"};
  portfolio:{space:Program; profileKey:string | null; state:"ready"; posts:unknown} | null;
  memberDestinations:{person:DisplayPerson; worldAvatarHtml:string; wardrobe:readonly ReviewWard[]; banners:readonly ReviewImage[]};
};
export function renderHtml(route:PinerRoute, adapter:AnonymousAdapter, options:StaticReviewOptions):string;
