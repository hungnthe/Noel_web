const types = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};

export function assetPath(pathname) {
  if (pathname === '/') return 'index.html';
  if (pathname === '/admin' || pathname === '/admin/') return 'admin.html';
  if (/^\/(?:fonts\/)?[a-z0-9_-]+\.(?:css|js|svg|webp|woff2|txt)$/i.test(pathname)) return pathname.slice(1);
  return null;
}

export function assetResponse(path, body) {
  const extension = path.split('.').pop();
  return new Response(body, { headers: {
    'content-type': types[extension],
    'cache-control': extension === 'html' ? 'no-store' : (['webp', 'woff2'].includes(extension) ? 'public, max-age=3600' : 'no-cache'),
  } });
}

export function protect(response) {
  const headers = new Headers(response.headers);
  headers.set('content-security-policy', "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com");
  headers.set('referrer-policy', 'no-referrer');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(response.body, { status: response.status, headers });
}

export function failure() {
  return Response.json({ error: 'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.' }, { status: 500, headers: { 'cache-control': 'no-store' } });
}
