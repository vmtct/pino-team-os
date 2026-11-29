// Append this bundle AFTER existing Chrome bootstrap (selection restoration first).
import {bindNativePortfolioLifecycle} from "./portfolio-native-lifecycle.mjs";
import {createPrivatePortfolioTransport} from "./private-portfolio-transport.mjs";
const active=Symbol.for("piner.privatePortfolio.entry");
export function mountPrivatePortfolio(win=globalThis.window){
 if(!win?.document)return null;
 const chrome=win.document.querySelector('[data-piner-shell]');
 const route=/^\/piner\/(house|mytime)(?:\/(grid))?$/.exec(win.location?.pathname??"");
 win[active]?.dispose();delete win[active];
 if(!route||chrome?.dataset?.privatePortfolioAdmitted!=="true"||chrome.dataset.memberSession!=="true")return null;
 const member=chrome.querySelector(".member"),space=route[1],tab=route[2]??"home";
 const slot=member?.querySelector("[data-private-portfolio-slot]");
 if(member?.dataset?.pinerSpace!==space||member.dataset.unifiedTab!==tab||!slot||typeof win.fetch!=="function")return null;
 const {read,readDetail}=createPrivatePortfolioTransport(win.fetch.bind(win));
 const mount=bindNativePortfolioLifecycle({chrome,slot,window:win,space,tab,read,readDetail});
 if(mount)win[active]=mount;
 return mount;
}
if(typeof window!=="undefined"){
 mountPrivatePortfolio(window);
 window.addEventListener?.("piner:program-tab-changed",()=>mountPrivatePortfolio(window));
}
