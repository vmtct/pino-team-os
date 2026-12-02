"use client";
// Controlled composition only; caller must supply the existing authorized provider.
import {useMemo,type ReactNode} from "react";
import {BoWishEventCatalog} from "./BoWishEventCatalog";
import type {NativeWishReversalBinding} from "./BoWishEventDetail";
import type {BoPersonWishRewardSource} from "./BoWishRewardSurface";
import {nativeCatalogReader,type WishEconomyMode,type ModeReader,type NativeRead} from "@/lib/person-pls-wish-bo-economy-consumer";
export function BoWishEconomyReadOnlyCatalog({centerId,state,readMode,read,legacy,mobileMenu,loadNativeRewardPreview,personReversal}:{centerId:string;state:WishEconomyMode;readMode:ModeReader;read:NativeRead;legacy:ReactNode;mobileMenu?:ReactNode;loadNativeRewardPreview?:BoPersonWishRewardSource;personReversal?:NativeWishReversalBinding}){
 const reader=useMemo(()=>state.centerId===centerId&&state.mode==="PERSON"?nativeCatalogReader(state,readMode,read):null,[centerId,state,readMode,read]);
 if(state.centerId!==centerId)return <p role="alert">Wish Center scope unavailable.</p>;
 if(state.mode==="DRAIN")return <p role="status">Wish economy transition in progress.</p>;
 if(state.mode==="ABSENT"||state.mode==="LEGACY")return <>{legacy}</>;
 if(!reader)return <p role="alert">Wish economy unavailable.</p>;
 return <BoWishEventCatalog key={centerId+":"+state.epoch} mode="PERSON" centerId={centerId} load={reader.load} loadDetail={reader.loadDetail} mobileMenu={mobileMenu} loadNativeRewardPreview={loadNativeRewardPreview} personReversal={personReversal}/>;
}
