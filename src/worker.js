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
const readMethod = method => method === 'GET' || method === 'HEAD';

function allowedPath(path, method) {
    if (/^\/otthontar\/api\/lakberendezo(?:\/|$)/.test(path)) {
        return (path === plannerCollection && (readMethod(method) || method === 'POST')) ||
            (plannerItem.test(path) && (readMethod(method) || method === 'PUT')) ||
            (path === plannerTemplates && readMethod(method)) ||
            (plannerTemplate.test(path) && (method === 'PUT' || method === 'DELETE'));
    }
    if (plannerPage.test(path) || plannerAsset.test(path)) return readMethod(method);
    return applicationPath.test(path);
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

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.pathname !== application && !url.pathname.startsWith(application + '/')) {
            return env.ASSETS.fetch(request);
        }
        if (url.origin !== publicOrigin) return unavailable(404);

        if (url.pathname === application) {
            url.pathname += '/';
            return Response.redirect(url, 308);
        }
        if (!allowedPath(url.pathname, request.method)) return unavailable(404);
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
        const session = request.headers.get('Cookie')?.split(';')
            .map(cookie => cookie.trim()).filter(cookie => cookie.startsWith('JSESSIONID='));
        if (session?.length === 1) headers.set('Cookie', session[0]);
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
            if (cookie.startsWith('JSESSIONID=')) responseHeaders.append('Set-Cookie', cookie);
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
            if (![publicOrigin, tunnelOrigin].includes(target.origin) ||
                !target.pathname.startsWith(application + '/')) return unavailable();
            responseHeaders.set('Location', target.pathname + target.search + target.hash);
        }
        return new Response(upstream.body, {
            status: upstream.status,
            headers: responseHeaders,
        });
    },
};
