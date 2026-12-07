import { api } from './app.mjs';
import { assetPath, assetResponse, failure, protect } from './http.mjs';
import assets from 'site:assets';

export default {
  async fetch(request, env, context) {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/')) {
        const db = {
          first: (sql, ...args) => env.DB.prepare(sql).bind(...args).first(),
          all: async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results,
          run: (sql, ...args) => env.DB.prepare(sql).bind(...args).run(),
        };
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.ADMIN_PASSWORD}:${ip}`));
        const client = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
        return protect(await api(request, db, env, client, task => context.waitUntil(task)));
      }
      if (request.method === 'GET' || request.method === 'HEAD') {
        const path = assetPath(url.pathname);
        if (path && Object.hasOwn(assets, path)) {
          const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(assets[path]), char => char.charCodeAt(0));
          return protect(assetResponse(path, body));
        }
      }
      return protect(new Response('Không tìm thấy trang.', { status: 404 }));
    } catch (error) {
      console.error('Yêu cầu gặp lỗi:', error.name);
      return protect(failure());
    }
  },
};
