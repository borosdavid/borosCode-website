# BorosCode

A [boroscode.com](https://boroscode.com/) nyilvános, magyar nyelvű projektportálja. A projektkártyák és a részletes bemutatóoldalak a `src/projects.json` verziózott konfigurációjából generálódnak; nem szükséges kézzel másolni a HTML-kártyákat.

## Belépési navigáció – PORTAL-AUTH-01

A generált `/belepes/` nyilvános, statikus oldal; nem létesít portál-sessiont, nincs kliens secret, token, JS, form vagy portal logout. A közös Auth UI szövegét és URL-szerződését használja, de a sessionfüggő auth-web/auth-ui modulokat nem tölti be. A MÁV meglévő `/mav-tracker/` útvonala visz a védett alkalmazásra; az Otthontár és modulja a saját meglévő belépését használja. Az engedélyezett belépési pontok és a fix Keycloak account URL a `src/auth-navigation.json` fájlban vannak, a renderelő szigorúan ellenőrzi őket. Az account URL 2026-12-22-i anonim HTTP ellenőrzésben 404; `accountAvailable: false`, aktív link csak külön ellenőrzött engedélyezés után. Nincs Worker, cookie, Access, OIDC callback vagy DNS változtatás. OTH-AUTH-03 után külön célzott SSO/route-átvétel, majd LAKB-AUTH-01. Kiadás: külön engedély, az előző aktív Worker verzió rögzítése és szükség esetén rollback; a főág automatikus deployt indíthat.

## Projekt hozzáadása – 00–03

1. Nyisd meg a `src/projects.json` állományt, és adj hozzá egy egyedi `id`, `slug`, `order` bejegyzést.
2. Add meg a magyar `title`, `summary`, `detail`, `features` mezőket, az `icon` helyett a `symbol` karaktert és a `theme` témát; opcionálisan `image` útvonalat (csak helyi `/assets/...`).
3. A nyilvános megjelenítést `visibility=public` szabályozza; `hidden` esetén nem generálódik kártya vagy részletező oldal.
4. Állítsd be a tényleges státuszt: `planned`, `development`, `available`. Nem működő alkalmazáshoz: `live=false`, `href=null`, `actionLabel=null`; a kártya csak az automatikusan generált `/projektek/<slug>/` bemutatóra mutat.
5. Csak kipróbált és külön jóváhagyott, már ténylegesen működő alkalmazásnál legyen `live=true`, biztonságos belső `href` és `actionLabel`. Az Otthontár meglévő címe `/otthontar/` marad.
6. Futtasd: `npm ci && npm run build && npm test && npm run build:verify && npm run check`. A `npm run dev` is előállítja a generált oldalakat.
7. Ellenőrizd az új projektet `/projektek/<slug>/` alatt, valamint az összes főoldali kártyát mobilon és desktopon. Az Otthontár bejelentkezést és PWA-t ne módosítsd.
8. Készíts külön feature branch-et és PR-t; a `main` összevonás a Cloudflare Workers Builds beállításától függően automatikus élesítést indíthat, ezért az csak külön jóváhagyás után történhet.

**Generált állományok:** `public/index.html`, `public/projektek/*/index.html`, `public/sitemap.xml`. Forrásként a `src/projects.json` és a `scripts/portal-render.mjs` szolgál. A `public/404.html` megmarad. Nincs új adatbázis, bejelentkezés vagy adminfelület.

**Biztonsági korlát:** az `/otthontar/` proxyját kizárólag a változatlan `src/worker.js` + `wrangler.jsonc` kezeli; az új portál-útvonalak statikus Workers Assets fájlok. A privát tudástár roadmap-titkait nem szabad a publikus projektadatlapon közzétenni.

## Snake integráció – Website 04

A Snake külön repóból, **rögzített commitból** került a `public/snake/` alá. A pontos forrás és fájllista: `src/snake-release.json`. A játék három JavaScript-modulja változatlanul a külön Snake-repóból származik; a `public/snake/index.html` és `styles.css` csak portálnavigációval, metaadatokkal bővült. A source `feat/snake-game-01` ág nem production release és a portálban csak a tesztelt statikus pillanatkép jelenik meg.

Frissítéskor először külön fejlesztési ágon válassz új Snake commitot, frissítsd a `src/snake-release.json` pinned commit mezőjét, majd a pontos commiton lévő helyi Snake klónnal futtasd: `node scripts/sync-snake.mjs /path/to/boroscode-snake`. Az index és CSS portálnavigációját külön tartsd meg vagy egyeztesd. Ezután `npm test && npm run build:verify && npm run check`, böngészős és valódi mobilpróba, végül felhasználói elfogadás szükséges.

A játék **nem igényel** Otthontár-fiókot, Spring Boot/MySQL backendet, API-t vagy külön Cloudflare Tunnel útvonalat. A `public/_headers` kizárólag `/snake/*` útvonalra engedi a saját ES-modulokat. A `src/worker.js` és `wrangler.jsonc` nem módosul. Nincs Service Worker vagy gyökér-PWA-regisztráció.

**Fontos:** a website `main` összevonás automatikus Cloudflare production deployt indíthat; a 00–03-as portál PR és a Website 04 külön ellenőrzése és kifejezett felhasználói élesítési engedélye szükséges.

## Sugárkövetéses jelenetszerkesztő

A `/raytracing/` szerkesztő fájljai a külön kódrepó rögzített commitjából származnak. A verzió és a fájlok SHA-256 lenyomata a `src/raytracing-release.json` fájlban szerepel. Frissítéskor a manifeszt egyeztetése után futtasd a `node scripts/sync-raytracing.mjs /helyi/boroscode-raytracing` parancsot a kiválasztott commiton lévő helyi klónnal. Ezután a `npm test` és az `npm run build:verify` ellenőrzi a portálbejegyzést, a fájlokat és az útvonalhoz tartozó fejléceket.

## Cloudflare Workers Builds

| Beállítás | Érték |
| --- | --- |
| GitHub repository | `borosdavid/borosCode-website` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | Üresen maradhat |
| Deploy command | `npm run deploy` |
| Node.js | 22 vagy újabb |

A `wrangler.jsonc` megadja a Worker nevét és a publikálandó `public/` könyvtárat. A `name` értékének egyeznie kell a Cloudflare-ben már létrehozott Worker nevével. Az alapértelmezett érték `boroscode-website`. A már a Workerhez rendelt `boroscode.com` egyéni domaint a Workers Builds beállításakor meg lehet tartani.

A betűtípus a Space Grotesk, licencszövege a `licenses/space-grotesk.txt` fájlban található. A tárolódobozok illusztrációja a főoldalhoz készült.

## Otthontár a főoldalról

A főoldal gombja a `https://boroscode.com/otthontar/` útvonalra visz. A Worker innen az Otthontár szerverére továbbítja a kéréseket. A leltárba az Otthontár saját felhasználónevével és jelszavával lehet belépni.

### Jelenlegi Ubuntu-alapú éles útvonal (2026-11-24-i dokumentált állapot)

A jelenlegi nyilvános `/otthontar/` útvonal a Cloudflare Worker és Tunnel mögötti **Ubuntu**-példányhoz kapcsolódik; a Windowsos leírás alább **elkülönített, opcionális tesztpéldányhoz** tartozik, nem az éles kiszolgáló kötelező telepítése. A rendszer állapotát és az Ubuntu-frissítés menetét az [Otthontár projektállapota](https://github.com/borosdavid/borosCode/blob/main/projekt/ALLAPOT.md), a [távoli hozzáférési leírás](https://github.com/borosdavid/borosCode/blob/main/projekt/SZERVER-TAVOLI-HOZZAFERES.md) és a [dev Ubuntu frissítési útmutató](https://github.com/borosdavid/borosCode/blob/dev/docs/KNOWHOW-ubuntu-frissites.md) tárgyalja. A Cloudflare-fiókban ténylegesen beállított tunnel és origin aktuális értékeit külön kell ellenőrizni.

**Nyitott üzemeltetési hiba:** az Otthontár HTML által generált, tartalomhash-es CSS/JS/manifest URL-ek közül több 404-et kap. A Worker `src/worker.js` allowlistája jelenleg csak az alapneveket engedi. A feladatot a [privát konzisztencia-vizsgálat](https://github.com/borosdavid/borosCode-knowledge/blob/main/reviews/2026-11-24-KONZISZTENCIA.md) dokumentálja. Ez a README-frissítés **nem jelent kódjavítást vagy újratelepítést**.

### Cloudflare – a korábbi Windows-tesztkonfiguráció részletei

Az alábbi korábbi Cloudflare-lépések egy Windows tesztoriginre (`127.0.0.1:18740`) vonatkoznak. Ne alkalmazd őket változatlanul az Ubuntu éles példányára.

### A Windows-tesztpéldány beállítása

A `borosdavid/borosCode` repó friss `dev` munkapéldányában:

```powershell
.\scripts\Build.ps1
# Ha a natív tesztpéldány már fut, állítsd le a helyi tesztprofilt.
# .\scripts\Start.ps1 -TestRun -Stop
$env:BIND_ADDRESS = '127.0.0.1'
$env:PUBLIC_ORIGIN = 'https://boroscode.com'
$env:APP_CONTEXT_PATH = '/otthontar'
$env:SESSION_COOKIE_SECURE = 'true'
$env:APP_UPLOAD_MAX_REQUEST_SIZE = '90MB'
.\scripts\Start.ps1 -TestRun -Native -NoBrowser
```

A helyi ellenőrző végpont `http://127.0.0.1:18740/otthontar/actuator/health`. Ha még nincs tesztfiók, PowerShellben futtasd a `.\scripts\Account.ps1 -TestRun -Action create -UserName david` parancsot. A jelszót a gépen adhatod meg. A tesztprofil külön MySQL-adatbázist és képmappát használ.

### Cloudflare beállítás

1. Tartsd meg a **Workers Free** és a **Zero Trust Free** csomagot. A `boroscode.com` egyéni domain maradjon a `boroscode-website` Workeren.
2. A **Zero Trust → Access controls → Service credentials → Service Tokens** alatt hozz létre egy `boroscode-website` szolgáltatási tokent. Jegyezd fel a kliensazonosítót, a titkot és a lejáratot.
3. A **Zero Trust → Access controls → Applications** alatt hozz létre egy **Self-hosted** alkalmazást a teljes `otthontar-origin.boroscode.com` hostnévre. Állíts be **Service Auth** szabályt, amely csak az előbb létrehozott tokent engedi. A háttérhost szabályára az alkalmazás útvonala mellett a többi útvonal is tartozzon.
4. A **Networking → Tunnels** alatt hozz létre tunnelt. A `cloudflared` csatlakozót a tesztpéldányt futtató Windows-gépen indítsd. A tunnel **Routes → Add route → Published application** alatt a hostnév legyen `otthontar-origin.boroscode.com`, a **Path** maradjon üres, a szolgáltatás pedig `http://127.0.0.1:18740`. Az origin beállításainál állítsd a **HTTP Host Header** értékét `boroscode.com`-ra, és kapcsold be a **Protect with Access** ellenőrzést az előbb létrehozott Access-alkalmazással.
5. A `boroscode-website` Worker **Settings → Variables and Secrets** menüjében adj hozzá két **Secret** értéket. Az `OTTHONTAR_ACCESS_CLIENT_ID` a kliensazonosító, az `OTTHONTAR_ACCESS_CLIENT_SECRET` a kliens titka. Ezzel telepítsd az új beállításokat. A két érték a Worker és az origin közötti hitelesítéshez tartozik. Lejárat előtt frissítsd őket.
6. Próbáld ki a `https://boroscode.com/otthontar/` címet. Ellenőrizd a bejelentkezést, a leltárt és egy tesztfotó feltöltését, majd kijelentkezés után a leltár újbóli megnyitását. A háttérhost közvetlen megnyitását a szolgáltatási token szabálya elutasítja.

Az alkalmazásfelhasználóknak az Otthontár saját belépése elegendő. Ha külön Cloudflare e-mailes ellenőrzést is szeretnél, akkor a `boroscode.com/otthontar` útvonalra és minden alútvonalára állíts be Access-szabályt. A háttérhost Service Auth alkalmazása ettől függetlenül szükséges.

A 90 MiB-os mentési korlát a Cloudflare Free 100 MB-os kérésméret-határán belül marad. A **Windowsos tesztorigin** eléréséhez a Windows-gépnek és a hozzá tartozó tunnelnek futnia kell. Az éles Ubuntu-környezetet ez a feltétel nem írja le.

[Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) · [Access service token](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) · [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

## Verziózott Otthontár-erőforrások (Worker-hibajavítás, 2026-11-24)

A Spring tartalomazonosítós URL-eket is kiadhat, például `/otthontar/inventory-05dd3b1888cc3bf8fbb4ec6e31139991.css`. A Worker allowlistája a név szerint ismert `inventory.css`, `inventory.js`, `auth.js`, `photo-input.js`, `pwa.js`, `sw.js`, `manifest.webmanifest` erőforrások **32 karakteres hexadecimális hash-sel** ellátott alakjait is továbbítja. Tetszőleges fájlútvonalat nem engedélyez.

Teszt: `npm test` – a `tests/worker-assets.test.js` pozitív, negatív, eredet- és hozzáférésvédelmi regressziós próbákat tartalmaz. A javítás és tesztfájl a `main` ágban található ([Worker-javítás](https://github.com/borosdavid/borosCode-website/commit/dad64331fdf03aa8177912786392dd3b10241668) · [tesztek](https://github.com/borosdavid/borosCode-website/commit/52083add2abb168c67c270ab4c06a7e4622b9704)).

**Éles verifikáció nyitott:** az itt végzett helyi Node-tesztek sikeresek, azonban ebből a munkamenetből sem a Workers Builds telepítés sikerét, sem a konkrét `boroscode.com` HTTP-válaszokat nem tudtuk megerősíteni. A következő ellenőrzés a Cloudflare build/deployment állapota, a hash-elt CSS/JS/manifest URL-ek 200-as válasza, majd a belépő, a hitelesített leltár és az origin Spring Security beállításai.
