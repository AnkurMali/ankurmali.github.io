// Cloudflare supplies the approximate country. The browser never sends a location.
import { DurableObject } from 'cloudflare:workers';

const origin = 'https://ankurmali.github.io';
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'no-store',
  'Vary': 'Origin',
  'X-Content-Type-Options': 'nosniff'
};
const noContent = () => new Response(null, {status:204, headers});

// One object serializes increments. Only anonymous counts by country and UTC
// day are stored. Each country has 30 rotating daily slots and one lifetime row.
export class CountryTotals extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS counts (
      code TEXT NOT NULL, slot INTEGER NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL,
      PRIMARY KEY(code,slot)
    ) WITHOUT ROWID`);
  }

  increment(code) {
    const day = Math.floor(Date.now() / 86400000);
    // Slot -1 holds the lifetime count and the first day for this region.
    this.sql.exec(`INSERT INTO counts(code,slot,day,n) VALUES (?, -1, ?, 1), (?, ?, ?, 1)
      ON CONFLICT(code,slot) DO UPDATE SET
      n = CASE WHEN slot = -1 OR day = excluded.day THEN n+1 ELSE 1 END,
      day = CASE WHEN slot = -1 THEN day ELSE excluded.day END`,
      code, day, code, day % 30, day);
  }

  totals() {
    const today = Math.floor(Date.now() / 86400000);
    const data = {since:null, all:{total:0, countries:{}}, month:{total:0, countries:{}}};
    let start = null;
    for (const row of this.sql.exec(`SELECT code,
      MIN(CASE WHEN slot = -1 THEN day END) AS firstDay,
      SUM(CASE WHEN slot = -1 THEN n ELSE 0 END) AS lifetime,
      SUM(CASE WHEN slot >= 0 AND day > ? THEN n ELSE 0 END) AS recent
      FROM counts GROUP BY code`, today - 30)) {
      start = start === null ? row.firstDay : Math.min(start, row.firstDay);
      for (const [period, n] of [[data.all, row.lifetime], [data.month, row.recent]]) {
        period.total += n;
        // Suppress sparse locations before returning the public response.
        if (n >= 3) period.countries[row.code] = n;
      }
    }
    if (start !== null) data.since = new Date(start*86400000).toISOString().slice(0,10);
    return data;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.headers.get('Origin') !== origin) return new Response(null, {status:403});
    if (url.search || !['/visit','/stats'].includes(url.pathname)) return new Response(null, {status:404, headers});
    if (request.method === 'OPTIONS') return noContent();
    if (request.method === 'GET' && url.pathname === '/stats') {
      return Response.json(await env.VISITS.getByName('profile').totals(), {headers});
    }
    if (request.method !== 'POST' || url.pathname !== '/visit') return new Response(null, {status:405, headers});
    const code = request.cf?.country;
    if ((request.body !== null && request.headers.get('Content-Length') !== '0') || request.headers.get('DNT') === '1' ||
        request.headers.get('Sec-GPC') === '1' || !/^[A-Z]{2}$/.test(code || '') ||
        ['XX','ZZ','EU'].includes(code) || /bot\b|crawler|spider|headless|preview/i.test(request.headers.get('User-Agent') || '')) {
      return noContent();
    }
    await env.VISITS.getByName('profile').increment(code);
    return noContent();
  }
};
