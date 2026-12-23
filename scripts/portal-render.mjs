// BorosCode public portal static renderer: data originates from src/projects.json.
// DO NOT use this module to proxy private application routes or expose admin/data APIs.
import authNavigation from "../src/auth-navigation.json" with {type:"json"};
function esc(value){return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}

function validate(list){
 if(!Array.isArray(list)||list.length===0)throw Error("Nonempty project array required");
 const ids=new Set(), slugs=new Set(), orders=new Set();
 const statuses=new Set(["planned","development","available"]), kinds=new Set(["static","dynamic","module","external"]), visibility=new Set(["public","hidden"]);
 for(const p of list){
  if(!p||typeof p!=="object")throw Error("Invalid project");
  if(!/^[a-z][a-z0-9-]*$/.test(p.id)||ids.has(p.id))throw Error("Invalid/duplicate id "+p.id);
  if(!/^[a-z][a-z0-9-]*$/.test(p.slug)||slugs.has(p.slug)||["projektek","assets","admin","api","belepes"].includes(p.slug))throw Error("Invalid/duplicate/reserved slug "+p.slug);
  if(!statuses.has(p.status)||!kinds.has(p.kind)||!visibility.has(p.visibility))throw Error("Invalid status/kind/visibility "+p.slug);
  if(!Number.isSafeInteger(p.order)||orders.has(p.order))throw Error("Invalid/duplicate order "+p.slug);
  if(![p.title,p.summary,p.detail,p.symbol,p.theme].every(x=>typeof x==="string"&&x.trim().length>0))throw Error("Missing required text "+p.slug);
  if(!Array.isArray(p.features)||p.features.length<1||!p.features.every(x=>typeof x==="string"&&x.trim()))throw Error("Invalid features "+p.slug);
  if(p.image!==null&&!/^\/assets\/[a-z0-9-]+\.(png|webp|svg|jpg)$/.test(p.image))throw Error("Invalid image "+p.slug);
  if(typeof p.live!=="boolean")throw Error("Live must be boolean "+p.slug);
  if(p.live){
   if(!p.href||!/^\/[a-z0-9/-]+\/$/.test(p.href)||!p.actionLabel)throw Error("Live project requires safe URL and label "+p.slug);
   if(p.slug==="otthontar"&&p.href!=="/otthontar/")throw Error("Otthontar URL must stay unchanged");
  } else if(p.href!==null||p.actionLabel!==null||p.status==="available")throw Error("Unreleased project cannot claim live access "+p.slug);
  if(p.kind==="external"&&p.live)throw Error("External live URLs need separate allowlist review");
  ids.add(p.id);slugs.add(p.slug);orders.add(p.order);
 }
 return [...list].filter(x=>x.visibility==="public").sort((a,b)=>a.order-b.order);
}

function badge(status){return status==="available"?"Elérhető":status==="development"?"Fejlesztés alatt":"Tervezett";}

function header(isHome=false){
 return `<a class="skip-link" href="#tartalom">Ugrás a tartalomra</a>
<header class="site-header"><div class="shell header-inner">
<a class="brand" href="/" aria-label="BorosCode – főoldal"><span class="brand-icon" aria-hidden="true">B.</span><span>BorosCode</span></a>
<nav aria-label="Fő navigáció"><a href="${isHome?"#projektek":"/#projektek"}">Projektek</a><a href="https://github.com/borosdavid" rel="noopener noreferrer">GitHub</a><a class="nav-login" href="/belepes/">Belépés</a></nav>
</div></header>`;
}

function footer(){return `<footer class="site-footer"><div class="shell footer-inner"><span>BorosCode</span><a href="/">Vissza a főoldalra</a></div></footer>`;}

function docHead(title,description,url){
 return `<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(description)}"><meta name="theme-color" content="#121613">
<meta property="og:type" content="website"><meta property="og:locale" content="hu_HU">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="https://boroscode.com${esc(url)}">
<link rel="canonical" href="https://boroscode.com${esc(url)}">
<link rel="icon" href="/assets/boroscode.png" type="image/png"><link rel="stylesheet" href="/styles.css">
<title>${esc(title)}</title></head>`;
}

function renderCard(p){
 const image=p.image?`<img class="card-photo" src="${esc(p.image)}" alt="" loading="lazy" width="640" height="420">`:`<div class="card-glyph" aria-hidden="true">${esc(p.symbol)}</div>`;
 const action=p.live?`<a class="card-action" href="${esc(p.href)}">${esc(p.actionLabel)} <span aria-hidden="true">↗</span></a>`:`<a class="card-action muted-action" href="/projektek/${esc(p.slug)}/">Projekt bemutatása <span aria-hidden="true">↗</span></a>`;
 return `<article class="project-card tone-${esc(p.theme)}" aria-labelledby="card-${esc(p.id)}">
<div class="card-media">${image}<span class="card-number">${String(p.order).padStart(2,"0")}</span></div>
<div class="card-body"><span class="status status-${esc(p.status)}">${badge(p.status)}</span>
<h3 id="card-${esc(p.id)}">${esc(p.title)}</h3><p>${esc(p.summary)}</p>
<div class="card-links">${action}<a class="card-secondary" href="/projektek/${esc(p.slug)}/">Részletek</a></div></div></article>`;
}

function renderHome(list){
 const visible=validate(list),cards=visible.map(renderCard).join("\n");
 return `${docHead("BorosCode – Saját webes fejlesztések","BorosCode hobbiprojektek: leltár, böngészős játékok és tervezett személyes eszközök.","/")}
<body id="teteje">${header(true)}
<main id="tartalom">
<section class="hero" aria-labelledby="bevezetes"><div class="shell hero-inner">
<div class="hero-copy"><p class="eyebrow">Önálló projektek · közös helyen</p>
<h1 id="bevezetes">Ötletekből<br><span>alkalmazások.</span></h1>
<p>Webes kísérletek, játékok és a mindennapokat segítő eszközök. Ismerd meg, mi működik már, és mi készül.</p>
<a class="button" href="#projektek">Projektek megtekintése</a></div>
<div class="hero-visual"><img src="/assets/otthontar.webp" width="1536" height="1024" alt="" fetchpriority="high"></div>
</div></section>
<section class="projects" id="projektek" aria-labelledby="projektek-cim"><div class="shell">
<div class="section-top"><div><p class="section-kicker">Projekttár</p><h2 class="section-title" id="projektek-cim">Felfedezésre vár</h2></div>
<p class="section-note">A működő alkalmazások külön megnyithatók. A tervezett projektek jelenleg bemutatóoldalt kapnak.</p></div>
<div class="project-grid">${cards}</div>
</div></section>
</main>${footer()}</body></html>\n`;
}

function renderDetail(p){
 const features=p.features.map(f=>`<li>${esc(f)}</li>`).join("");
 const action=p.live?`<a class="button" href="${esc(p.href)}">${esc(p.actionLabel)}</a>`:`<p class="notice">Ez a projekt még nem indítható a BorosCode portálról.</p>`;
 return `${docHead(`${p.title} – BorosCode`,p.summary,`/projektek/${p.slug}/`)}
<body>${header()}
<main id="tartalom" class="detail-page"><div class="shell">
<a class="back-link" href="/#projektek">← Vissza a projektekhez</a>
<section class="detail-hero tone-${esc(p.theme)}" aria-labelledby="detail-title">
<div class="detail-symbol" aria-hidden="true">${esc(p.symbol)}</div>
<div><span class="status status-${esc(p.status)}">${badge(p.status)}</span>
<h1 id="detail-title">${esc(p.title)}</h1><p class="detail-lead">${esc(p.summary)}</p></div>
</section>
<div class="detail-grid"><section aria-labelledby="detail-about"><p class="section-kicker">A projektről</p><h2 id="detail-about">Mi készül?</h2><p>${esc(p.detail)}</p>${action}</section>
<section class="detail-feature" aria-labelledby="detail-features"><p class="section-kicker">Főbb funkciók</p><h2 id="detail-features">Áttekintés</h2><ul>${features}</ul></section></div>
</div></main>${footer()}</body></html>\n`;
}


// Only already published application entry points are accepted. A static portal
// cannot establish a trusted OIDC session, issue logout or inspect IdP cookies.
const allowedAuthEntries = Object.freeze({
 mav: "/mav-tracker/",
 otthontar: "/otthontar/",
 lakberendezo: "/otthontar/lakberendezo/"
});
const accountUrl = "https://auth.boroscode.com/realms/boroscode/account/";

function validateAuthNavigation(list, config=authNavigation){
 const visible=validate(list);
 if(!config || config.issuer!=="https://auth.boroscode.com/realms/boroscode" ||
    config.accountUrl!==accountUrl || typeof config.accountAvailable!=="boolean" ||
    !Array.isArray(config.entries) || config.entries.length!==3)throw Error("Invalid portal auth config");
 const required=["mav","otthontar","lakberendezo"];
 return required.map((id,i)=>{
  const e=config.entries[i], project=visible.find(p=>p.id===id);
  if(!e || e.id!==id || e.href!==allowedAuthEntries[id] || !project?.live || project.href!==e.href ||
     e.mode!==(id==="mav"?"central":"existing"))throw Error("Invalid portal auth entry: "+id);
  return {...e,title:project.title};
 });
}

function renderLogin(list, config=authNavigation){
 const entries=validateAuthNavigation(list,config);
 const [mav,...legacy]=entries;
 const central=`<article class="auth-card auth-central" aria-labelledby="central-auth"><h2 id="central-auth">${esc(mav.title)}</h2>
<p>A központi BorosCode-fiókkal használható. Ha már van érvényes munkameneted, az alkalmazás kezeli a továbblépést.</p>
<a class="button" href="${esc(mav.href)}">Belépés BorosCode-fiókkal <span aria-hidden="true">↗</span></a></article>`;
 const remaining=legacy.map(e=>`<article class="auth-card" aria-labelledby="auth-${esc(e.id)}"><h3 id="auth-${esc(e.id)}">${esc(e.title)}</h3>
<a class="auth-entry" href="${esc(e.href)}">${esc(e.title)} megnyitása <span aria-hidden="true">↗</span></a></article>`).join("\n");
 const account=config.accountAvailable
 ?`<a class="auth-entry" href="${esc(config.accountUrl)}" rel="noreferrer">BorosCode-fiók kezelése <span aria-hidden="true">↗</span></a>`
 :`<p>A központi fiókkezelés közvetlenül egyelőre nem érhető el.</p>`;
 return `${docHead("Belépés – BorosCode","Válaszd ki a BorosCode alkalmazást, amelybe be szeretnél lépni.","/belepes/")}
<body>${header()}
<main id="tartalom" class="detail-page auth-page"><div class="shell auth-shell">
<a class="back-link" href="/#projektek">← Vissza a projektekhez</a>
<h1>Belépés</h1>
<p class="auth-lead">Válaszd ki az alkalmazást. A portál nyilvános, a bejelentkezést és a kijelentkezést minden alkalmazás maga kezeli.</p>
${central}
<section class="auth-existing" aria-labelledby="existing-auth"><h2 id="existing-auth">Belépés a meglévő fiókkal</h2>
<p>Az Otthontár és a Lakberendező egyelőre az Otthontár-fiókot használja.</p>
<div class="auth-grid">${remaining}</div></section>
<section class="auth-account" aria-labelledby="account-auth"><h2 id="account-auth">Fiókkezelés</h2>${account}</section>
</div></main>${footer()}</body></html>\n`;
}

function sitemap(list){
 const paths=["/",...validate(list).map(p=>`/projektek/${p.slug}/`)];
 return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p=>`  <url><loc>https://boroscode.com${esc(p)}</loc></url>`).join("\n")}\n</urlset>\n`;
}
export {esc,validate,renderHome,renderDetail,renderLogin,validateAuthNavigation,sitemap};
