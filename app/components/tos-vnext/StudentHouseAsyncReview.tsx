"use client";
/** PAP-2768: opt-in async presentation. Host supplies an admitted read model.
 * No confirmed scene, real command, media fallback, or inferred viewer permission.
 * The canonical Ambient host renders Wearing independently of the Gift command. */
import type {ReactNode} from "react";
import {TosVNextStation} from "./TosVNextStation";
import {DressingAvatarScene} from "@/app/pinoria-tv/dressing-avatar-scene";
import {asyncGiftStationTurn,asyncGiftTvOffers,asyncGiftAmbientWearing,type AsyncGiftReview,type GiftWearing} from "@/lib/pap2768-student-house-async-review";
import type {GiftIntent} from "@/lib/pap2768-student-house-gift";

type StationHost=Omit<Parameters<typeof TosVNextStation>[0],"giftAdapter">;
export function StudentHouseAsyncStation({host,review,operatorAllowed,submit}:{
 host:StationHost;review:AsyncGiftReview;operatorAllowed:boolean;submit:(intent:GiftIntent)=>Promise<void>
}){
 const allowed=operatorAllowed&&host.centerId===review.fixture.centerId&&host.authorizedCenterIds.includes(review.fixture.centerId);
 const turn=allowed?asyncGiftStationTurn(review):null;
 return <TosVNextStation {...host} giftAdapter={turn?{turn,canChoose:true,submit,presentation:"ASYNC_WEARING"}:undefined}/>;
}
export type AsyncGiftViewerScope=Readonly<{canView:boolean;centerId:string;visitId:string}>;
/** During Ambient, the host supplies its own scoped canonical Wearing renderer.
 * Never use a selected Item or a command receipt to paint an Avatar. */
export function StudentHouseAsyncTv({review,viewer,renderAmbient,renderPresence}:{
 review:AsyncGiftReview;viewer:AsyncGiftViewerScope;
 renderAmbient:(wearing:GiftWearing|null)=>ReactNode;
 renderPresence:(phase:"HELLO"|"FAREWELL")=>ReactNode;
}){
 if(!viewer.canView||viewer.centerId!==review.fixture.centerId||viewer.visitId!==review.fixture.visitId)return null;
 if(review.phase==="HELLO"||review.phase==="FAREWELL")return <>{renderPresence(review.phase)}</>;
 const items=asyncGiftTvOffers(review);
 if(review.phase==="CHOICE"&&items.length>0)return <DressingAvatarScene name={review.fixture.learnerName} items={items}/>;
 return <>{renderAmbient(asyncGiftAmbientWearing(review))}</>;
}
