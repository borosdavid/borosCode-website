# BorosCode portál 06 – kiadási jegyzőkönyv és kézi átvétel

**Dátum:** 2026-12-06  
**Kiadás:** 00–03 portál + 04 Snake statikus játék  
**Státusz:** fejlesztői automatizált ellenőrzés megtörtént; **Cloudflare preview URL, valódi böngészős/eszközös ellenőrzés, Otthontár hitelesített próba, production deployment ID és felhasználói elfogadás nélkül production nem adható ki.**

## Forrás és függőségek

- Website 00–03: [PR #1](https://github.com/borosdavid/borosCode-website/pull/1), feature/portal-00-03-20261204.
- Snake Website 04: [PR #2](https://github.com/borosdavid/borosCode-website/pull/2), feature/portal-04-snake-20261205, **PR #1 ágára épül**.
- Snake forrás: [Snake PR #1](https://github.com/borosdavid/boroscode-snake/pull/1), változatlan JS-modulok a `6785724662991d42e98b60b331be999b4910b35b` commitból.
- Előző website production Git állapot: `b695ccbe7c6f41a18fa8082306ad60411b440694` (`main` a 2026-12-06-i ellenőrzéskor). Ez Git-visszalépési kiindulópont, **nem azonos a Cloudflare production deployment ID-val**.
- Cloudflare Workers Builds ellenőrzése mindkét korábbi PR-headen sikeres, miután `"previews": {}` került a `wrangler.jsonc`-be; az új CSP-javítás végleges buildjét külön is ellenőrizni kell.
- A Snake `public/_headers` részletesebb szabályának `! Content-Security-Policy` direktívára van szüksége, különben a globális `/*` és a `/snake/*` szabály ugyanazt a fejlécet **összefűzve** adhatja vissza. Hivatkozás: https://developers.cloudflare.com/workers/static-assets/headers/ .
- Az `src/worker.js` és az `/otthontar/*` `wrangler.jsonc` route nem változhat.

## Kötelező átadási tesztek

| Ellenőrzés | Mit és hogyan? | Státusz |
| --- | --- | --- |
| npm ci / npm test | Github Actions PR #2 utolsó commit | új CI ellenőrzése |
| Generált oldalak | `npm run build:verify` | új CI ellenőrzése |
| Wrangler | `npm run check` (deploy --dry-run) | új CI ellenőrzése |
| Cloudflare preview | Preview build sikeres, **külön Preview URL** a Previews fülről | **Nyitott** |
| Kezdőlap | Preview root, 6 kártya és céljaik, mobil 320/390/768 és desktop | **Nyitott** |
| Bemutatók | `/projektek/snake/` és mind a hat belső útvonal, újratöltés, SEO/meta | **Nyitott** |
| Snake játék | `/snake/`, HTML 200; `styles.css`, `ui.js`, `session.js`, `game.js` 200 helyes MIME; WASD/nyilak, 4 mobilgomb, collision/reset; JS konzol hiba nélkül | **Nyitott** |
| CSP | A `/snake/` válasz csak a *specifikus* CSP-t adja, `script-src 'self'`; más statikus oldalak megtartják a `default-src 'none'` scripttiltását | **Nyitott** |
| Hibaoldal | Ismeretlen `/projektek/...` és `/snake/nincs.js` → 404 | **Nyitott** |
| Otthontár | A `https://boroscode.com/otthontar/` origin valós működésén (preview esetén eltérhet a host miatt), bejelentkezési átirányítás, CSS/JS/manifest, anon API elutasítás, CSRF, kilépés, iPhone PWA scope | **Nyitott** |
| Secrets | Production titkok neve megvan, értéket ne ossz meg; Preview titkok külön konfigurálandók, ha kellenek | **Nyitott** |
| Rollback | Cloudflare Dashboardban előző működő deployment ID feljegyzése és visszaállítási út, titkok változatlanok | **Nyitott** |
| Jóváhagyás | Az új nyilvános kezdőlap + Snake megtekintésére és a production deployra **felhasználói elfogadás** | **Nyitott** |

## Javasolt összevonás / kiadás – csak a kapuk teljesülése után

1. A végleges PR #2 preview-ján ellenőrizni a Snake játékot és a kártyás portált. Az Otthontár egyedi origin-korlátját (a Worker ellenőrzi a pontos `https://boroscode.com` hostot) a **production környezettel egyező hoston** kell regressziózni; ezért a Cloudflare preview-n megjelenő esetleges 404 nem értelmezhető automatikusan éles Otthontár-hibaként.
2. Előző production Worker deployment ID-t és Cloudflare dashboard rollback lehetőséget feljegyezni.
3. Felhasználói vizuális és kifejezett élesítési jóváhagyás.
4. PR #1 előbb a `main` ágra, **csak ha preview/kiadási teszt engedi**; PR #2 base frissítése `main`-re és összevonása ugyanabban a kontrollált kiadási körben, új ellenőrzés mellett. Először ne kapjon egyéb, nem érintett alkalmazásmódosítást.
5. Cloudflare production Workers Builds eredményét és **valós deployment ID-ját** ellenőrizni, majd public smoke: `/`, `/projektek/snake/`, `/snake/`, CSS/JS MIME, `/otthontar/` 302 → 200, anonim API tiltás.
6. Hiba esetén Cloudflare előző **azonosított** működő deployment visszaállítása. Ne töröld az Otthontár sessiont, Tunnel-t, secrets értékeket, adatbázist, fotókat vagy PWA cache-eket.
7. A privát `borosCode-knowledge/main` tudástárban rögzíteni: éles commit, deployment ID, HTTP eredmények, valódi eszközpróbák, rollback pont és megmaradt hibák.

**Nem állítjuk, hogy a fenti nyitott tételek elvégződtek pusztán a Github Actions / Workers Builds sikeréből.**
