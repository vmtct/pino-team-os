// PAP-2457 / PNR-APP-HUB — read-only Piner member destinations.
export const PINO_ZALO_CHAT_URL = "https://zalo.me/0374686860";

const sections = [ {id:"home",label:"Trang chủ",href:"/piner",icon:'<path d="M20 12H4m7-7-7 7 7 7"/>'},
 {id:"avatar", label:"Avatar", icon:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>'},
 {id:"ward", label:"Tủ đồ", icon:'<path d="m8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z"/>'},
 {id:"wish", label:"Ước", icon:'<path d="m12 2 2.8 6.3 6.7 1-4.9 4.8 1.2 6.9-5.8-3.2-5.8 3.2 1.2-6.9-4.9-4.8 6.7-1Z"/>'}
];
const escape = value => String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const pinLabels = ["PIN hiện tại", "PIN mới", "Xác nhận PIN mới"];

export function renderMemberGreeting(person) {
 const name=typeof person?.givenName==="string"?person.givenName.trim():"";
 const initial=Array.from(name)[0]?.toLocaleUpperCase("vi")??"";
 return '<div class="destination-greeting">'+(initial?'<span aria-hidden="true">'+escape(initial)+'</span>':"")+'<strong>Xin chào'+(name?", "+escape(name):"")+'</strong></div>';
}

export function renderMemberDestinationLinks() {
 return '<div class="destination-links"><a href="#my-profile">Hồ sơ của tôi</a><a href="#pinoria-avatar">Pinoria</a></div>';
}

export function renderMemberDestinations({person, worldAvatarHtml, wardrobe, banners, houseRuntime = false, ownProfile = null}, backPath) {
 const back = '<a class="destination-back" href="'+escape(backPath)+'" data-destination-back aria-label="Quay lại chương trình">‹</a>';
 const header = title => '<header class="destination-header">'+back+'<h1 tabindex="-1">'+title+'</h1></header>';
 const liveProfile=ownProfile!==null;
 const profileName=liveProfile?(ownProfile.person?.displayName??"Chưa có thông tin"):person.displayName;
 const profileCode=liveProfile?(ownProfile.person?.code??"Chưa có mã"):person.code;
 const profileLabel=liveProfile
  ?(ownProfile.state==="ready"?"":'<p role="status">Chưa tải được hồ sơ. Vui lòng thử lại.</p>')
  :'<p class="destination-fixture">Hồ sơ mẫu</p>';
 const pinPanel=liveProfile
  ?'<section class="destination-card"><h2>Đổi PIN</h2><p id="runtime-pin-note">Đổi PIN chưa khả dụng.</p><form aria-describedby="runtime-pin-note" autocomplete="off">'+
    pinLabels.map(label=>'<label>'+label+'<input type="password" disabled autocomplete="off"></label>').join("")+
    '<button type="button" disabled>Đổi PIN</button></form></section>'
  :'<section class="destination-card"><h2>Đổi PIN</h2><p id="demo-pin-note">Mô phỏng. Chỉ nhập mã PIN mẫu.</p><form data-demo-pin aria-describedby="demo-pin-note" autocomplete="off">'+
    pinLabels.map(label=>'<label>'+label+'<input type="password" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" required></label>').join("")+
    '<button type="button" data-demo-pin-action>Mô phỏng đổi PIN</button><p role="status" data-pin-result></p></form></section>';
 const profile = '<section class="destination-screen" data-destination="my-profile" hidden>'+header("Hồ sơ của tôi")+
  '<div class="destination-content"><section class="destination-card">'+profileLabel+
  '<dl class="destination-properties"><div><dt>Họ và tên</dt><dd>'+escape(profileName)+'</dd></div><div><dt>Mã hồ sơ</dt><dd>'+escape(profileCode)+'</dd></div></dl></section>'+
  pinPanel+
  '<a class="destination-card destination-support" href="'+PINO_ZALO_CHAT_URL+'" rel="noreferrer">Chat với PINO <span aria-hidden="true">↗</span></a></div></section>';
 const nav = sections.map(({id,label,icon,href})=>'<a href="'+(href??"#pinoria-"+id)+'" aria-label="'+label+'" title="'+label+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg></a>').join("");
 const owned = wardrobe.map((item,index)=>'<li><button type="button" class="ward-tile" data-ward-item="'+index+'" aria-label="'+escape(item.name)+'"><img src="'+escape(item.image)+'" alt=""></button><dialog class="ward-detail" aria-labelledby="ward-title-'+index+'"><div class="ward-detail-heading"><h2 id="ward-title-'+index+'">'+escape(item.name)+'</h2><button type="button" data-ward-close aria-label="Đóng">×</button></div><img src="'+escape(item.image)+'" alt=""><p>'+escape(item.slot)+'</p></dialog></li>').join("");
 const slides = banners.map(banner=>'<figure class="wish-banner" data-wish-slide><img src="'+escape(banner.image)+'" alt="'+escape(banner.title)+'"></figure>').join("");
 const dots = banners.map((_,index)=>'<span data-wish-dot'+(index===0?' data-active="true"':"")+'></span>').join("");
 const chevron = direction=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+(direction<0?"m15 5-7 7 7 7":"m9 5 7 7-7 7")+'"/></svg>';
 const panels = '<section data-pinoria-view="avatar" aria-label="Avatar">'+worldAvatarHtml+'</section>'+
  '<section data-pinoria-view="ward" hidden><ul class="destination-wardrobe">'+owned+'</ul></section>'+
  '<section data-pinoria-view="wish" hidden><div aria-label="Banner Ước" data-wish-carousel><div data-wish-track tabindex="0" aria-label="Vuốt ngang để xem banner">'+slides+'</div>'+
  '<div class="wish-controls"><button type="button" data-wish-step="-1" aria-label="Banner trước">'+chevron(-1)+'</button><button type="button" data-wish-step="1" aria-label="Banner tiếp theo">'+chevron(1)+'</button></div><div class="wish-dots" aria-hidden="true">'+dots+'</div><span class="wish-status" role="status" data-wish-count>1 / '+banners.length+'</span></div></section>';
 return profile+'<section class="destination-screen" data-destination="pinoria"'+(houseRuntime?' data-house-pinoria-runtime':"")+' tabindex="-1" aria-label="Pinoria" hidden>'+
  '<div class="destination-content">'+panels+'</div><nav class="pinoria-nav" aria-label="Điều hướng Pinoria">'+nav+'</nav></section>';
}
