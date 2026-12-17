/** PAP-1380: crop the existing 270×480 Loadout canvas without changing its layer geometry. */
export const HOUSE_SQUARE_AVATAR_VIEWPORT = Object.freeze({viewBox:"0 105 270 270",width:480,height:480});
export const FULL_AVATAR_VIEWPORT = Object.freeze({viewBox:"0 0 270 480",width:"100%",height:"100%"});
export function tvAvatarViewport(houseSquare:boolean){return houseSquare?HOUSE_SQUARE_AVATAR_VIEWPORT:FULL_AVATAR_VIEWPORT;}
