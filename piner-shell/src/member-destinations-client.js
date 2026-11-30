// PAP-2457 — local M1-A interactions. Operates only when the explicit view model renders destinations.
(function(){
 const root=document.querySelector("[data-member-destinations]");
 if(!root)return;
 const member=root.querySelector(".member");
 const menu=member.querySelector(".profile-panel");
 const switcher=member.querySelector(".profile-switch");
 const profile=root.querySelector('[data-destination="my-profile"]');
 const pinoria=root.querySelector('[data-destination="pinoria"]');
 const pinForm=profile.querySelector("[data-demo-pin]");
 const pinResult=pinForm.querySelector("[data-pin-result]");
 const allowedViews=["avatar","ward","wish"];
 let activeScreen;

 function closeMenu(){
  menu.hidden=true;
  switcher.setAttribute("aria-expanded","false");
 }

 function showLocation(focus){
  const fragment=location.hash.slice(1);
  const view=fragment.startsWith("pinoria-")?fragment.slice("pinoria-".length):null;
  const next=fragment==="my-profile"?profile:allowedViews.includes(view)?pinoria:null;
  if(activeScreen===profile&&next!==profile){pinForm.reset();pinResult.textContent="";}
  const changed=activeScreen!==next;
  activeScreen=next;
  member.hidden=!!next;
  profile.hidden=next!==profile;
  pinoria.hidden=next!==pinoria;
  for(const panel of pinoria.querySelectorAll("[data-pinoria-view]")){
   panel.hidden=panel.dataset.pinoriaView!==view;
  }
  for(const link of pinoria.querySelectorAll('nav a[href^="#pinoria-"]')){
   if(link.hash===location.hash)link.setAttribute("aria-current","page");
   else link.removeAttribute("aria-current");
  }
  if(next)closeMenu();
  if(focus&&changed){
   if(next)(next.querySelector("h1")??next).focus();
   else switcher.focus();
  }
 }

 for(const link of root.querySelectorAll("[data-destination-back]")){
  link.addEventListener("click",event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   if(history.state?.pinerDestinationEntry)history.back();
   else {history.replaceState(history.state,"",location.pathname+location.search);showLocation(true);}
  });
 }
 for(const link of menu.querySelectorAll(".destination-links a")){
  link.addEventListener("click",event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   history.pushState({pinerDestinationEntry:true},"",link.hash);
   showLocation(true);
  });
 }
 for(const link of pinoria.querySelectorAll('nav a[href^="#pinoria-"]')){
  link.addEventListener("click",event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   history.replaceState(history.state,"",link.hash);
   showLocation(true);
  });
 }
 window.addEventListener("hashchange",()=>showLocation(true));
 window.addEventListener("popstate",()=>showLocation(true));
 showLocation(!!location.hash);

 pinForm.addEventListener("input",()=>{pinResult.textContent="";});
 function simulatePinChange(){
  if(!pinForm.reportValidity())return;
  const [current,next,confirmation]=Array.from(pinForm.querySelectorAll("input"),input=>input.value);
  if(![current,next,confirmation].every(pin=>/^[0-9]{6}$/.test(pin)))return;
  if(next!==confirmation){pinResult.textContent="Xác nhận PIN không khớp.";return;}
  if(next===current){pinResult.textContent="PIN mới phải khác PIN hiện tại.";return;}
  pinForm.reset();
  pinResult.textContent="Đã hoàn tất mô phỏng đổi PIN.";
 }
 pinForm.addEventListener("submit",event=>event.preventDefault());
 pinForm.querySelector("[data-demo-pin-action]").addEventListener("click",simulatePinChange);
 pinForm.addEventListener("keydown",event=>{
  if(event.key!=="Enter"||event.isComposing||event.target.tagName!=="INPUT")return;
  event.preventDefault();
  simulatePinChange();
 });
 for(const tile of pinoria.querySelectorAll("[data-ward-item]")){
  const detail=tile.nextElementSibling;
  tile.addEventListener("click",()=>detail.showModal());
  detail.querySelector("[data-ward-close]").addEventListener("click",()=>detail.close());
  detail.addEventListener("close",()=>tile.focus());
 }
 const slides=Array.from(pinoria.querySelectorAll("[data-wish-slide]"));
 const count=pinoria.querySelector("[data-wish-count]");
 const dots=Array.from(pinoria.querySelectorAll("[data-wish-dot]"));
 const track=pinoria.querySelector("[data-wish-track]");
 let index=0;
 track.addEventListener("scroll",()=>{
  if(!track.clientWidth)return;
  index=Math.round(track.scrollLeft/track.clientWidth);
  count.textContent=(index+1)+" / "+slides.length;
  dots.forEach((dot,position)=>dot.toggleAttribute("data-active",position===index));
 });
 for(const button of pinoria.querySelectorAll("[data-wish-step]")){
  button.addEventListener("click",()=>{
   const next=(index+Number(button.dataset.wishStep)+slides.length)%slides.length;
   track.scrollTo({left:next*track.clientWidth,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  });
 }
})();
