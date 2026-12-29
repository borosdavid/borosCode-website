const publicOrigin = 'https://boroscode.com';
const application = '/otthontar';
const tunnelOrigin = 'https://otthontar-origin.boroscode.com';
// Keep the proxy allowlist narrow while accepting Spring's content-fingerprinted static resources.
const applicationPath = /^\/otthontar\/(?:$|(?:leltar|api|auth|icons)(?:\/|$)|(?:login|logout|offline\.html|inventory(?:-[0-9a-f]{32})?\.css|(?:inventory|auth|photo-input|pwa|sw)(?:-[0-9a-f]{32})?\.js|manifest(?:-[0-9a-f]{32})?\.webmanifest)$)/;
const plannerPage = /^\/otthontar\/lakberendezo\/?$/;
const plannerAsset = /^\/otthontar\/lakberendezo\/(?:editor(?:-[0-9a-f]{32})?\.css|(?:autosave|board|editor|exchange|features|file-controls|geometry|pdf|placement|project|studio)(?:-[0-9a-f]{32})?\.js)$/;
const plannerCollection = '/otthontar/api/lakberendezo/projects';
const plannerItem = /^\/otthontar\/api\/lakberendezo\/projects\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const plannerTemplates = plannerCollection + '/templates';
const plannerTemplate = /^\/otthontar\/api\/lakberendezo\/projects\/templates\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const oidcAuthorize = application + '/oauth2/authorization/boroscode';
const oidcCallback = application + '/login/oauth2/code/boroscode';
const oidcBackchannel = application + '/logout/connect/back-channel/boroscode';
const idp = 'https://auth.boroscode.com';
const idpProtocol = '/realms/boroscode/protocol/openid-connect/';
const readMethod = method => method === 'GET' || method === 'HEAD';

function allowedPath(path, method, oidc) {
    if ([oidcAuthorize, oidcCallback, oidcBackchannel].includes(path)) {
        return oidc && (path === oidcBackchannel ? method === 'POST' : method === 'GET');
    }
    if (/^\/otthontar\/api\/lakberendezo(?:\/|$)/.test(path)) {
        return (path === plannerCollection && (readMethod(method) || method === 'POST')) ||
            (plannerItem.test(path) && (readMethod(method) || method === 'PUT')) ||
            (path === plannerTemplates && readMethod(method)) ||
            (plannerTemplate.test(path) && (method === 'PUT' || method === 'DELETE'));
    }
    if (plannerPage.test(path) || plannerAsset.test(path)) return readMethod(method);
    return applicationPath.test(path);
}

function validOidcRedirect(target, path, method) {
    if (target.origin !== idp || target.username || target.password || target.hash) return false;
    const one = (key, value) => {
        const entries = target.searchParams.getAll(key);
        return entries.length === 1 && (value === undefined ? entries[0].length > 0 : entries[0] === value);
    };
    if (path === oidcAuthorize && method === 'GET' && target.pathname === idpProtocol + 'auth') {
        return one('client_id', 'otthontar') && one('redirect_uri', publicOrigin + oidcCallback) &&
            one('response_type', 'code') && one('state') && one('nonce') &&
            one('code_challenge') && one('code_challenge_method', 'S256') && one('scope') &&
            target.searchParams.get('scope').split(' ').includes('openid');
    }
    return path === application + '/logout' && method === 'POST' &&
        target.pathname === idpProtocol + 'logout' &&
        one('post_logout_redirect_uri', publicOrigin + application + '/auth/login') &&
        one('id_token_hint');
}

function validCentralCookie(value) {
    const parts = value.split(';').map(part => part.trim());
    if (!parts.shift()?.startsWith('OTHSESSION=')) return false;
    const attrs = new Map();
    for (const part of parts) {
        const index = part.indexOf('=');
        const key = (index < 0 ? part : part.slice(0, index)).toLowerCase();
        if (attrs.has(key)) return false;
        attrs.set(key, index < 0 ? '' : part.slice(index + 1));
    }
    return !attrs.has('domain') && attrs.get('path') === application &&
        attrs.get('secure') === '' && attrs.get('httponly') === '' &&
        attrs.get('samesite')?.toLowerCase() === 'lax';
}

const requestHeaders = [
    'accept', 'accept-language', 'content-type', 'origin', 'range', 'sec-fetch-site',
    'x-csrf-token', 'x-otthontar-request', 'x-otthontar-user', 'x-otthontar-save-id',
];

function unavailable(status = 503) {
    return new Response('Az Otthontár jelenleg nem érhető el. Próbáld meg később.', {
        status,
        headers: {
            'Cache-Control': 'no-store',
            'Content-Type': 'text/plain; charset=UTF-8',
        },
    });
}

// MÁV uses its own password-protected gateway, never the unprotected backend.
const mavOrigin = 'https://mav-origin.boroscode.com';
const mavPath = /^\/mav-tracker\/(?:$|(?:sw\.js|assets\.json|icon\.svg|manifest\.webmanifest)|assets\/[A-Za-z0-9._-]+\.(?:js|css|wasm)|api\/v1\/(?:manifest|[a-f0-9]{64}\/(?:manifest|offline|stops|departures|candidates|live|trips\/[^/]+)))$/;
function mavUnavailable(status=503) {
    return new Response('A MÁV Tracker jelenleg nem érhető el.', {status,headers:{'Cache-Control':'private, no-store','Content-Type':'text/plain; charset=UTF-8'}});
}
async function mavProxy(request,url,env) {
    if(url.origin!==publicOrigin) return mavUnavailable(404);
    if(!readMethod(request.method)) return mavUnavailable(405);
    if(url.pathname==='/mav-tracker') return Response.redirect(publicOrigin+'/mav-tracker/',308);
    if(!mavPath.test(url.pathname)||/%(?:2f|5c|00)/i.test(url.pathname)) return mavUnavailable(404);
    // Disabled until the password-protected 18744 origin is verified separately.
    if(env.MAV_ROUTE_ENABLED!=='true') return mavUnavailable();
    const authorization=request.headers.get('Authorization');
    if(!authorization || !/^Basic [A-Za-z0-9+/=]+$/i.test(authorization)) {
        return new Response('Hitelesítés szükséges.',{status:401,headers:{'WWW-Authenticate':'Basic realm="MAV Tracker", charset="UTF-8"','Cache-Control':'private, no-store'}});
    }
    const target=new URL(mavOrigin);
    target.pathname=url.pathname;target.search=url.search;
    const headers=new Headers({Authorization:authorization});
    for(const name of ['accept','accept-encoding','accept-language','range']) {
        const value=request.headers.get(name);if(value!==null)headers.set(name,value);
    }
    let upstream;
    try{upstream=await fetch(target,{method:request.method,headers,redirect:'manual',cache:'no-store'});}catch{return mavUnavailable();}
    if(upstream.status>=300&&upstream.status<400)return mavUnavailable(502);
    const responseHeaders=new Headers(upstream.headers);
    responseHeaders.set('Cache-Control','private, no-store');
    responseHeaders.delete('Set-Cookie');
    if(upstream.status===401)responseHeaders.set('WWW-Authenticate','Basic realm="MAV Tracker", charset="UTF-8"');
    return new Response(upstream.body,{status:upstream.status,headers:responseHeaders});
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if(url.pathname==='/mav-tracker'||url.pathname.startsWith('/mav-tracker/')) return mavProxy(request,url,env);
        if (url.pathname !== application && !url.pathname.startsWith(application + '/')) {
            return env.ASSETS.fetch(request);
        }
        if (url.origin !== publicOrigin) return unavailable(404);

        if (url.pathname === application) {
            url.pathname += '/';
            return Response.redirect(url, 308);
        }
        const oidc = env.OTTHONTAR_OIDC_ENABLED === 'true';
        if (!allowedPath(url.pathname, request.method, oidc)) return unavailable(404);
        if (!env.OTTHONTAR_ACCESS_CLIENT_ID || !env.OTTHONTAR_ACCESS_CLIENT_SECRET) {
            return unavailable();
        }

        const upstreamUrl = new URL(tunnelOrigin);
        upstreamUrl.pathname = url.pathname;
        upstreamUrl.search = url.search;
        const headers = new Headers();
        for (const name of requestHeaders) {
            const value = request.headers.get(name);
            if (value !== null) headers.set(name, value);
        }
        const cookies = request.headers.get('Cookie')?.split(';').map(cookie => cookie.trim()) || [];
        const session = [];
        for (const name of oidc ? ['JSESSIONID=', 'OTHSESSION='] : ['JSESSIONID=']) {
            const matching = cookies.filter(cookie => cookie.startsWith(name));
            if (matching.length === 1) session.push(matching[0]);
        }
        if (session.length) headers.set('Cookie', session.join('; '));
        headers.set('CF-Access-Client-Id', env.OTTHONTAR_ACCESS_CLIENT_ID);
        headers.set('CF-Access-Client-Secret', env.OTTHONTAR_ACCESS_CLIENT_SECRET);

        let upstream;
        try {
            upstream = await fetch(upstreamUrl, {
                method: request.method,
                headers,
                body: request.body,
                redirect: 'manual',
                cache: 'no-store',
            });
        } catch {
            return unavailable();
        }

        const responseHeaders = new Headers(upstream.headers);
        responseHeaders.set('Cache-Control', 'no-store');
        responseHeaders.delete('Set-Cookie');
        for (const cookie of upstream.headers.getAll?.('Set-Cookie') ?? upstream.headers.getSetCookie()) {
            if (cookie.startsWith('JSESSIONID=') || (oidc && validCentralCookie(cookie))) {
                responseHeaders.append('Set-Cookie', cookie);
            }
        }
        const location = responseHeaders.get('Location');
        if (location) {
            // Keep login and logout on the public path. Never follow an upstream redirect with credentials.
            let target;
            try {
                target = new URL(location, url);
            } catch {
                return unavailable();
            }
            if (oidc && validOidcRedirect(target, url.pathname, request.method)) {
                responseHeaders.set('Location', target.href);
            } else {
                if (![publicOrigin, tunnelOrigin].includes(target.origin) ||
                    !target.pathname.startsWith(application + '/')) return unavailable();
                responseHeaders.set('Location', target.pathname + target.search + target.hash);
            }
        }
        return new Response(upstream.body, {
            status: upstream.status,
            headers: responseHeaders,
        });
    },
};
