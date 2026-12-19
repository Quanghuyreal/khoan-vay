/* Máy chủ tài khoản (Cloudflare Worker + D1).
   Tệp này công khai nên KHÔNG chứa bí mật. Ba thứ sau đặt trong phần cài đặt của Cloudflare:
   - SIGNUP_CODE (secret): đáp án câu hỏi đặc biệt khi tạo tài khoản
   - GH_TOKEN    (secret): mã GitHub CHỈ ĐỌC, chỉ cho kho dữ liệu
   - DB          (D1 binding): nơi giữ tài khoản
   Máy chủ chỉ đọc dữ liệu khoản vay, không có đường nào để sửa. */
const ORIGIN = 'https://quanghuyreal.github.io', REPO = 'https://api.github.com/repos/Quanghuyreal/khoan-vay-du-lieu';
const DAY = 864e5, HOUR = 36e5, MAX_USERS = 200;

const bad = (status, code) => Object.assign(new Error(code), { status, code });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, locked INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)', // uid = '*' là chủ kho
  'CREATE TABLE IF NOT EXISTS nonces (n TEXT PRIMARY KEY, exp INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)'];
let made = false;
const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);

// Đếm trước rồi mới kiểm tra, để nhiều yêu cầu cùng lúc không lách được giới hạn
const hit = async (env, k, max, ms) => {
  const t = Date.now(), r = await q(env, 'INSERT INTO hits (k, n, exp) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN exp < ?3 THEN 1 ELSE n + 1 END, exp = CASE WHEN exp < ?3 THEN ?2 ELSE exp END RETURNING n', k, t + ms, t).first();
  if (r.n > max) throw bad(429, 'many');
};
const unhit = (env, k) => q(env, 'UPDATE hits SET n = n - 1 WHERE k = ?1 AND n > 0', k).run();

const session = async (env, uid, ms) => {
  const t = rand(), now = Date.now();
  await env.DB.batch([q(env, 'DELETE FROM sessions WHERE exp < ?1', now), q(env, 'DELETE FROM nonces WHERE exp < ?1', now), q(env, 'DELETE FROM hits WHERE exp < ?1', now), q(env, 'INSERT INTO sessions (hash, uid, exp) VALUES (?1, ?2, ?3)', await sha(t), uid, now + ms)]);
  return t;
};
const who = async (env, req) => {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''); if (!/^[0-9a-f]{64}$/.test(t)) throw bad(401, 'expired');
  const h = await sha(t), s = await q(env, 'SELECT s.uid, u.id, u.name, u.username, u.locked, u.seen FROM sessions s LEFT JOIN users u ON u.id = s.uid WHERE s.hash = ?1 AND s.exp > ?2', h, Date.now()).first();
  if (!s || (s.uid !== '*' && (!s.id || s.locked))) throw bad(401, 'expired');
  return { ...s, h, owner: s.uid === '*' };
};
const owner = async (env, req) => { const s = await who(env, req); if (!s.owner) throw bad(403, 'denied'); return s; };
const gh = (env, path, accept) => fetch(REPO + path, { headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: accept, 'User-Agent': 'khoan-vay', 'X-GitHub-Api-Version': '2022-11-28' } });
const userName = s => String(s ?? '').trim().toLowerCase();
const isKey = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s); // khóa suy từ mật khẩu, trình duyệt đã băm 600.000 vòng

const routes = {
  'POST /signup': async (env, req, ip, b) => {
    const name = String(b.name ?? '').trim().replace(/\s+/g, ' '), u = userName(b.username), code = String(b.code ?? '').trim().slice(0, 100), ki = 'su:' + ip;
    if (!env.SIGNUP_CODE) throw bad(500, 'setup');
    await hit(env, ki, 5, HOUR); await hit(env, 'su:*', 50, DAY);           // dò đáp án: 5 lần/giờ mỗi máy, 50 lần/ngày tất cả
    if (!same(await sha(code), await sha(String(env.SIGNUP_CODE).trim()))) throw bad(403, 'code');
    await unhit(env, ki); await unhit(env, 'su:*');
    if (name.length < 2 || name.length > 60) throw bad(400, 'name');
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) throw bad(400, 'username');
    if (!isKey(b.key)) throw bad(400, 'password');
    if ((await q(env, 'SELECT COUNT(*) AS n FROM users').first()).n >= MAX_USERS) throw bad(403, 'full');
    const id = crypto.randomUUID(), salt = rand(), now = Date.now();
    const r = await q(env, 'INSERT INTO users (id, username, name, salt, hash, created, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT (username) DO NOTHING RETURNING id', id, u, name, salt, await sha(salt + b.key), now).first();
    if (!r) throw bad(409, 'taken');
    return { token: await session(env, id, 30 * DAY), name };
  },
  'POST /login': async (env, req, ip, b) => {
    const u = userName(b.username).slice(0, 40), ki = 'li:' + ip, ku = 'lu:' + u;
    await hit(env, ki, 30, HOUR / 4); await hit(env, ku, 10, HOUR / 4);
    const r = await q(env, 'SELECT id, name, salt, hash, locked FROM users WHERE username = ?1', u).first(), h = await sha((r?.salt || 'x') + (isKey(b.key) ? b.key : ''));
    if (!r || !same(h, r.hash)) throw bad(403, 'login');
    if (r.locked) throw bad(403, 'locked');
    await unhit(env, ki); await unhit(env, ku); await q(env, 'UPDATE users SET seen = ?1 WHERE id = ?2', Date.now(), r.id).run();
    return { token: await session(env, r.id, 30 * DAY), name: r.name };
  },
  'POST /logout': async (env, req) => { const s = await who(env, req); await q(env, 'DELETE FROM sessions WHERE hash = ?1', s.h).run(); return {}; },
  'GET /data': async (env, req) => {
    const s = await who(env, req), now = Date.now();
    if (!s.owner && now - s.seen > HOUR) await q(env, 'UPDATE users SET seen = ?1 WHERE id = ?2', now, s.id).run();
    const r = await gh(env, '/contents/data.json?ref=main', 'application/vnd.github.raw+json'); if (!r.ok) throw bad(502, 'source');
    return new Response(r.body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  },
  // Chủ kho chứng minh quyền sửa mà không gửi mã GitHub cho máy chủ: ghi một mẩu chứa số ngẫu nhiên vào kho riêng, máy chủ đọc lại
  'POST /nonce': async (env, req, ip) => { await hit(env, 'no:' + ip, 60, HOUR); const n = rand(); await q(env, 'INSERT INTO nonces (n, exp) VALUES (?1, ?2)', n, Date.now() + 3e5).run(); return { nonce: n }; },
  'POST /owner': async (env, req, ip, b) => {
    await hit(env, 'ow:' + ip, 60, HOUR); if (!/^[0-9a-f]{40,64}$/.test(b.sha || '')) throw bad(400, 'denied');
    const r = await gh(env, '/git/blobs/' + b.sha, 'application/vnd.github.raw+json'); if (!r.ok) throw bad(r.status === 404 ? 403 : 502, r.status === 404 ? 'denied' : 'source');
    const n = (await r.text()).slice(0, 100).match(/^khoan-vay:([0-9a-f]{64})$/)?.[1]; if (!n) throw bad(403, 'denied');
    if (!await q(env, 'DELETE FROM nonces WHERE n = ?1 AND exp > ?2 RETURNING n', n, Date.now()).first()) throw bad(403, 'denied');
    return { token: await session(env, '*', DAY / 2) };
  },
  'GET /users': async (env, req) => { await owner(env, req); return { users: (await q(env, 'SELECT id, username, name, locked, created, seen FROM users ORDER BY created DESC').all()).results }; },
  'POST /lock': async (env, req, ip, b) => { await owner(env, req); const id = String(b.id), on = b.locked ? 1 : 0; await env.DB.batch([q(env, 'UPDATE users SET locked = ?1 WHERE id = ?2', on, id), ...(on ? [q(env, 'DELETE FROM sessions WHERE uid = ?1', id)] : [])]); return {}; },
  'POST /remove': async (env, req, ip, b) => { await owner(env, req); const id = String(b.id); await env.DB.batch([q(env, 'DELETE FROM sessions WHERE uid = ?1', id), q(env, 'DELETE FROM users WHERE id = ?1', id)]); return {}; },
};

export default {
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    let res;
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const f = routes[`${req.method} ${new URL(req.url).pathname}`]; if (!f) throw bad(404, 'notfound');
      if (!made) { await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))); made = true; }
      let b = {}; if (req.method === 'POST') { const t = await req.text(); if (t.length > 4000) throw bad(400, 'big'); try { b = JSON.parse(t || '{}') || {}; } catch { throw bad(400, 'json'); } }
      const o = await f(env, req, req.headers.get('CF-Connecting-IP') || '-', b);
      res = o instanceof Response ? o : Response.json(o);
    } catch (e) { if (!e.status) console.error(e.message); res = Response.json({ error: e.status ? e.code : 'server' }, { status: e.status || 500 }); }
    const h = new Headers(res.headers); for (const k in cors) h.set(k, cors[k]);
    return new Response(res.body, { status: res.status, headers: h });
  },
};
