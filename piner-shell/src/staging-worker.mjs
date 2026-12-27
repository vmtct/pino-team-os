// PAP-1952 / PNR-APP-HUB — Staging ONLY, suppress Cloudflare automatic HTML mutation
// without allowing third-party scripts or weakening no-store on member shell responses.
import base from "./worker.mjs";
import {parseRoute} from "./adapter.mjs";
import {readMemberChrome} from "./member-session.mjs";
import {readMemberDestinationsReview} from "./member-destinations-review.mjs";
import {readOwnProfileRuntime} from "./own-profile-runtime.mjs";
import {fixture as memberDestinationsFixture, stylesheet as destinationsCss, script as destinationsJs} from "./member-destinations-staging.generated.mjs";
import {readStaticReviewPortfolio} from "./static-review-portfolio.mjs";
import {isPortfolioPrefix,handlePrivatePortfolio,portfolioAdmitted,portfolioReaderPage,readPortfolioSubjects} from "./private-portfolio-gateway.mjs";
import {isHousePinoriaPrefix,handleHousePinoria} from "./house-pinoria-gateway.mjs";
import {housePinoriaClient,housePinoriaCss} from "./house-pinoria-render.mjs";
const PIN_ROUTES = new Map([
  ["/api/piner/afterschool/pin/login", "POST"],
  ["/api/piner/afterschool/pin/change", "POST"],
  ["/api/piner/afterschool/session", "GET"],
  ["/api/piner/afterschool/students", "GET"],
  ["/api/piner/afterschool/logout", "POST"],
]);

const LOGIN_PATH = "/login";
const INTERNAL_LOGIN_PATH = "/piner-space/afterschool/login";
const NEXT_STATIC = /^\/_next\/static\/(?:[\w.-]+\/)*[\w.-]+\.(?:js|css|woff2)$/;

async function forwardAfterschoolPin(request, service, allowedMethods) {
  if (!allowedMethods.includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: allowedMethods.join(", ") } });
  }
  try {
    // Forward the original request so Identity can validate its origin and session.
    if (service) return await service.fetch(request);
  } catch {
    // The shell can still render if the Identity Worker is unavailable.
  }
  return Response.json({ error: { code: "identity_unavailable" } }, { status: 503 });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (isHousePinoriaPrefix(path)) return handleHousePinoria(request, env);
    if (path === "/piner-member-destinations.css" || path === "/piner-member-destinations.js") {
      const headers = {"Cache-Control":"no-store, no-transform","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","X-Piner-Environment":"staging"};
      if (env?.APP_ENV !== "staging" || env?.PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED !== "true" || url.origin !== "https://app.staging.pinohouse.art") return new Response(null,{status:404,headers});
      if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers:{...headers,Allow:"GET, HEAD"}});
      const css=path.endsWith(".css");
      const house = env.PINER_HOUSE_PINORIA_READ_ENABLED === "true";
      const body = css ? destinationsCss + (house ? "\n" + housePinoriaCss : "")
        : destinationsJs + (house ? "\n" + housePinoriaClient : "");
      return new Response(request.method==="HEAD"?null:body,{headers:{...headers,"Content-Type":css?"text/css; charset=utf-8":"application/javascript; charset=utf-8"}});
    }
    // Entire private namespace is terminal before PIN, assets, auth or storage.
    if(isPortfolioPrefix(path))return handlePrivatePortfolio(request,env);
    const readerPage=portfolioReaderPage(path);
    const admitted=readerPage&&portfolioAdmitted(request,env);
    // A configured reader cannot downgrade to the separate synthetic review path
    // when its binding or host/environment admission is unavailable.
    if(readerPage&&env?.PINER_PRIVATE_PORTFOLIO_ENABLED==="true"&&!admitted)return handlePrivatePortfolio(request,env);
    const isPinRoute = path.startsWith("/api/piner/afterschool/");
    const isCanonicalLogin = path === LOGIN_PATH;
    const isLegacyLogin = path === INTERNAL_LOGIN_PATH;
    const isLogin = isCanonicalLogin || isLegacyLogin;
    const isAsset = NEXT_STATIC.test(path);
    const method = PIN_ROUTES.get(path);
    const allowedMethods = isLogin || isAsset ? ["GET", "HEAD"] : method ? [method] : null;
    let response;
    const route = parseRoute(path);
    const shellRead = route && ["GET", "HEAD"].includes(request.method);
    const loginRead = isCanonicalLogin && ["GET", "HEAD"].includes(request.method);
    let memberChrome=null, sessionUnavailable=false;
    if(shellRead || loginRead){try{memberChrome=await readMemberChrome(request,env?.AFTERSCHOOL_PIN_WORKER,shellRead ? route : {kind:"launcher"},Date.now(),admitted?{portfolioSubjects:r=>readPortfolioSubjects(r,env)}:{});}catch{sessionUnavailable=true;}}
    const redirect = (target) => new Response(null, {status: 302, headers:{Location:new URL(target,request.url).href,"Cache-Control":"no-store, no-transform","X-Robots-Tag":"noindex, nofollow, noarchive",Vary:"Cookie"}});
    if (isLegacyLogin && allowedMethods.includes(request.method)) {
      // Canonical public URL; never honor query-supplied redirect destinations.
      response = new Response(null, { status: 308, headers: { Location: new URL(LOGIN_PATH, request.url).href } });
    } else if (sessionUnavailable) {
      // An unavailable validator is not an anonymous session. Stop the redirect loop without admitting member data.
      response=new Response(request.method==="HEAD"?null:'<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Piner APP</title><main><h1>Chưa thể kiểm tra phiên đăng nhập</h1><p>Vui lòng thử lại sau ít phút. Không cần nhập lại PIN.</p><a href="/">Thử lại</a></main></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store, no-transform","X-Robots-Tag":"noindex, nofollow, noarchive","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",Vary:"Cookie"}});
    } else if (shellRead && !memberChrome) {
      response = redirect(LOGIN_PATH);
    } else if (memberChrome && (loginRead || (shellRead && path === "/")) && portfolioAdmitted(request,env)) {
      // PIN login returns to /. Keep the explicit program launcher at /piner.
      response = redirect("/piner/house");
    } else if (loginRead && memberChrome) {
      response = redirect("/");
    } else {
      // Rewrite only the page request. PIN API requests remain the original Request.
      const forwarded = isCanonicalLogin && allowedMethods.includes(request.method)
        ? new Request(new URL(INTERNAL_LOGIN_PATH, request.url), request)
        : request;
      // Once admitted, dependency failures and empty subjects never select samples.
      const portfolio = admitted&&memberChrome ? {space:route.space,profileKey:route.space==="house"?memberChrome.selectedId:null,state:memberChrome.studentState==="error"?"error":route.space==="house"&&!memberChrome.selectedId?"no-profile":"loading",posts:[]} : shellRead && memberChrome ? await readStaticReviewPortfolio(request, env, memberChrome) : null;
      const destinationsReview = shellRead && memberChrome ? await readMemberDestinationsReview(request,env,memberChrome) : null;
      const destinationsAdmitted = destinationsReview?.allowed === true;
      const houseRuntime = destinationsAdmitted && route?.space === "house" && url.origin === "https://app.staging.pinohouse.art"
        && env?.PINER_HOUSE_PINORIA_READ_ENABLED === "true";
      const reviewed = houseRuntime ? {...memberDestinationsFixture, houseRuntime:true, worldAvatarHtml:"", wardrobe:[]} : memberDestinationsFixture;
      const ownProfile = destinationsAdmitted ? await readOwnProfileRuntime(request,env,memberChrome,destinationsReview) : null;
      // The runtime profile never falls back to the fixture account or selected learner.
      const destinations = ownProfile && ownProfile.state !== "disabled"
        ? {...reviewed, ownProfile, person:ownProfile.person ?? {displayName:null,code:null}} : reviewed;
      response = allowedMethods
        ? await forwardAfterschoolPin(forwarded, env?.AFTERSCHOOL_PIN_WORKER, allowedMethods)
        : isPinRoute ? new Response(null, { status: 404 }) : await base.fetch(request, env, ctx, { afterschoolLoginAvailable: typeof env?.AFTERSCHOOL_PIN_WORKER?.fetch === "function", memberChrome, portfolio, privatePortfolio:admitted, memberDestinationsAdmitted:destinationsAdmitted, memberDestinations:destinationsAdmitted?destinations:null });
    }
    const headers = new Headers(response.headers);
    headers.set("X-Piner-Environment", "staging");
    if (isPinRoute || isLogin || isAsset) {
      headers.set("Cache-Control", "no-store, no-transform");
      headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      headers.set("X-Content-Type-Options", "nosniff");
      if (isLogin) {
        headers.set("X-Frame-Options", "DENY");
        headers.set("Referrer-Policy", "no-referrer");
      }
    } else if ((headers.get("Content-Type") || "").includes("text/html")) {
      headers.set("Cache-Control", "no-store, no-transform");
      if(memberChrome?.runtime){headers.set("Content-Security-Policy",headers.get("Content-Security-Policy").replace("connect-src 'none'","connect-src 'self'"));headers.set("Vary","Cookie");}
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
