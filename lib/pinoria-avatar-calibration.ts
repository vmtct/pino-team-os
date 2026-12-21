/** PAP-2936: single calibration geometry shared by Canvas and SVG avatar projections. */
export const AVATAR_CANVAS={width:270,height:480} as const;
export const AVATAR_ORIGIN={x:AVATAR_CANVAS.width/2,y:AVATAR_CANVAS.height*.52} as const;
type Position={positionX:number;positionY:number};
type Size={width:number;height:number};
/** For SVG without decoded dimensions, the whole stage with xMidYMid meet is the same contain geometry. */
export function avatarItemGeometry(position:Position,size:Size=AVATAR_CANVAS){
 const {width:W,height:H}=AVATAR_CANVAS;const {x:ox,y:oy}=AVATAR_ORIGIN;
 if(!Number.isFinite(size.width)||!Number.isFinite(size.height)||size.width<=0||size.height<=0)return null;
 const fit=Math.min(W/size.width,H/size.height),width=size.width*fit,height=size.height*fit;
 return {x:ox+position.positionX*W,y:oy+position.positionY*H,imageX:(W-width)/2-ox,imageY:(H-height)/2-oy,width,height};
}
export const AVATAR_CONTAIN_BOX={imageX:-AVATAR_ORIGIN.x,imageY:-AVATAR_ORIGIN.y,...AVATAR_CANVAS,preserveAspectRatio:"xMidYMid meet"} as const;
export const AVATAR_REFERENCE_BOX={...AVATAR_CONTAIN_BOX,imageY:-AVATAR_CANVAS.height/2} as const;
