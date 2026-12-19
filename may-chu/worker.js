/* Máy chủ tài khoản (Cloudflare Worker + D1).
   Tệp này công khai nên KHÔNG chứa bí mật. Ba thứ sau đặt trong phần cài đặt của Cloudflare:
   - SIGNUP_CODE (secret): pass công ty, dùng để tạo tài khoản và đăng nhập lần đầu trên mỗi máy
   - GH_TOKEN    (secret): mã GitHub Contents read and write, chỉ cho kho dữ liệu
   - DB          (D1 binding): nơi giữ tài khoản
   Mọi tài khoản đều xem và sửa được. Mỗi lần sửa là một commit ghi username, nên xem lại và khôi phục được. */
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
  'CREATE TABLE IF NOT EXISTS devices (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)',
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
  await env.DB.batch([q(env, 'DELETE FROM sessions WHERE exp < ?1', now), q(env, 'DELETE FROM nonces WHERE exp < ?1', now), q(env, 'DELETE FROM hits WHERE exp < ?1', now), q(env, 'DELETE FROM devices WHERE exp < ?1', now), q(env, 'INSERT INTO sessions (hash, uid, exp) VALUES (?1, ?2, ?3)', await sha(t), uid, now + ms)]);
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
const pass = async (env, b) => { if (!env.SIGNUP_CODE) throw bad(500, 'setup'); return same(await sha(String(b.code ?? '').trim().slice(0, 100)), await sha(String(env.SIGNUP_CODE).trim())); };

// Máy quen: khóa ngẫu nhiên giữ trên máy, chỉ dùng được cho đúng username đã nhập pass trên máy đó. Băm kèm pass nên đổi pass thì mọi máy quen hết hiệu lực
const devHash = (env, t) => sha(t + ':' + String(env.SIGNUP_CODE).trim());
const device = async (env, uid) => { const t = rand(); await q(env, 'INSERT INTO devices (hash, uid, exp) VALUES (?1, ?2, ?3)', await devHash(env, t), uid, Date.now() + 180 * DAY).run(); return t; };

// ---------- Sửa dữ liệu ----------
const enc = s => { const u = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < u.length; i += 32768) r += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(r); };
const dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const obj = x => x && typeof x === 'object' && !Array.isArray(x), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clean = x => { if (Array.isArray(x)) x.forEach(clean); else if (obj(x)) for (const k of Object.keys(x)) { if (['__proto__', 'constructor', 'prototype'].includes(k)) throw bad(400, 'shape'); clean(x[k]); } };
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = obj(b[k]) ? merge(own(o, k) && obj(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
const change = (doc, { op, path, data }, by) => {
  const [c, id] = path.split('/'), box = doc[c], old = own(box, id) ? box[id] : null;
  if (op === 'del') { if (c !== 'banks') throw bad(400, 'shape'); if (Object.values(doc.loans).some(l => l.bank === id)) throw bad(409, 'used'); delete box[id]; return; }
  if (c === 'loans') {
    if (op === 'put' && old && Object.keys(old.log || {}).length > 1) throw bad(409, 'gone');       // không ghi đè khoản vay đã có lịch sử
    const g = {}; for (const [k, e] of Object.entries(obj(data.log) ? data.log : {})) if (op === 'put' || !own(old?.log || {}, k)) g[k] = { t: new Date().toISOString(), a: String(e?.a ?? '').slice(0, 2000), u: by }; // giờ và tên do máy chủ ghi
    if (!Object.keys(g).length) throw bad(400, 'shape'); data = { ...data, log: g };
  }
  if (op === 'patch' && !old) throw bad(409, 'gone');
  box[id] = op === 'put' ? data : merge(old, data);
  if (c === 'loans') { // khoản vay hỏng sẽ làm trang của mọi người không tính được
    const l = box[id], day = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)), n = x => Number.isSafeInteger(x) && x >= 0;
    if (typeof l.code !== 'string' || !l.code.trim() || !own(doc.banks, l.bank) || !day(l.start) || !day(l.due) || l.start >= l.due || !n(l.principal) || !l.principal || !(Number.isFinite(l.rate) && l.rate >= 0 && l.rate < 100) || !Array.isArray(l.rates || []) || !Array.isArray(l.schedule || []) || !obj(l.cars || {}) || !obj(l.fees || {}) || !obj(l.payments || {})) throw bad(400, 'shape');
    for (const p of Object.values(l.payments || {})) if (!obj(p) || !day(p.date) || !n(p.principal || 0)) throw bad(400, 'shape');
  }
};

const routes = {
  // Dò pass: 5 lần sai/giờ mỗi máy, 50 lần sai/ngày tất cả. Đếm trước, đúng thì trả lại lượt.
  'POST /signup': async (env, req, ip, b) => {
    const u = userName(b.username), ki = 'su:' + ip; await hit(env, ki, 5, HOUR); await hit(env, 'su:*', 50, DAY);
    if (!await pass(env, b)) throw bad(403, 'code');
    await unhit(env, ki); await unhit(env, 'su:*');
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) throw bad(400, 'username');
    if ((await q(env, 'SELECT COUNT(*) AS n FROM users').first()).n >= MAX_USERS) throw bad(403, 'full');
    const id = crypto.randomUUID(), now = Date.now();
    const r = await q(env, "INSERT INTO users (id, username, name, salt, hash, created, seen) VALUES (?1, ?2, ?2, '', '', ?3, ?3) ON CONFLICT (username) DO NOTHING RETURNING id", id, u, now).first();
    if (!r) throw bad(409, 'taken');
    return { token: await session(env, id, 30 * DAY), dev: b.keep === true ? await device(env, id) : '' };
  },
  'POST /login': async (env, req, ip, b) => {
    const u = userName(b.username).slice(0, 40), r = await q(env, 'SELECT id, locked FROM users WHERE username = ?1', u).first();
    if (!b.code) { // không có pass: chỉ nhận máy quen của đúng username này
      if (!env.SIGNUP_CODE) throw bad(500, 'setup');
      const d = r && /^[0-9a-f]{64}$/.test(b.dev || '') && await q(env, 'UPDATE devices SET exp = ?1 WHERE hash = ?2 AND uid = ?3 AND exp > ?4 RETURNING uid', Date.now() + 180 * DAY, await devHash(env, b.dev), r.id, Date.now()).first();
      if (!d) throw bad(403, 'needpass'); if (r.locked) throw bad(403, 'locked');
      await q(env, 'UPDATE users SET seen = ?1 WHERE id = ?2', Date.now(), r.id).run();
      return { token: await session(env, r.id, 30 * DAY) };
    }
    const ki = 'su:' + ip, ku = r ? 'lu:' + u : 'su:*'; await hit(env, ki, 5, HOUR); await hit(env, ku, r ? 20 : 50, DAY);
    if (!await pass(env, b)) throw bad(403, 'login');
    await unhit(env, ki); await unhit(env, ku);
    if (!r) throw bad(403, 'nouser'); if (r.locked) throw bad(403, 'locked');
    await q(env, 'UPDATE users SET seen = ?1 WHERE id = ?2', Date.now(), r.id).run();
    return { token: await session(env, r.id, 30 * DAY), dev: b.keep === true ? await device(env, r.id) : '' };
  },
  'POST /logout': async (env, req) => { const s = await who(env, req); await q(env, 'DELETE FROM sessions WHERE hash = ?1', s.h).run(); return {}; },
  'GET /data': async (env, req) => {
    const s = await who(env, req), now = Date.now();
    if (!s.owner && now - s.seen > HOUR) await q(env, 'UPDATE users SET seen = ?1 WHERE id = ?2', now, s.id).run();
    const r = await gh(env, '/contents/data.json?ref=main', 'application/vnd.github.raw+json'); if (!r.ok) throw bad(502, 'source');
    return new Response(r.body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  },
  'POST /write': async (env, req, ip, b) => {
    const s = await who(env, req), by = s.owner ? 'chủ kho' : s.username;
    if (!['put', 'patch', 'del'].includes(b.op) || !/^(banks|loans)\/[\w-]{1,64}$|^settings\/main$/.test(b.path || '') || (b.op !== 'del' && !obj(b.data))) throw bad(400, 'shape');
    if (['__proto__', 'constructor', 'prototype'].includes(b.path.split('/')[1])) throw bad(400, 'shape'); clean(b.data);
    for (let i = 0; i < 4; i++) {
      const r = await gh(env, '/contents/data.json?ref=main', 'application/vnd.github.object+json'); if (!r.ok) throw bad(502, 'source');
      const j = await r.json(); if (j.encoding !== 'base64' || !j.content) throw bad(502, 'source');
      const doc = JSON.parse(dec(j.content)); if (!obj(doc.loans) || !obj(doc.banks)) throw bad(502, 'source'); doc.settings ||= {};
      change(doc, b, by); doc.updated = new Date().toISOString();
      const w = await fetch(REPO + '/contents/data.json', { method: 'PUT', headers: { Authorization: 'Bearer ' + env.GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'khoan-vay', 'Content-Type': 'application/json' }, body: JSON.stringify({ message: `Cập nhật dữ liệu khoản vay (${by})`, branch: 'main', sha: j.sha, content: enc(JSON.stringify(doc, null, 1)) }) });
      if (w.ok) return { doc };
      if (w.status !== 409 && w.status !== 422) throw bad(502, w.status === 403 || w.status === 404 ? 'readonly' : 'source');
      await new Promise(f => setTimeout(f, 200 * (i + 1)));          // người khác vừa lưu: đọc lại rồi áp thay đổi lên bản mới
    }
    throw bad(409, 'busy');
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
  'GET /users': async (env, req) => { await owner(env, req); return { users: (await q(env, 'SELECT id, username, locked, created, seen FROM users ORDER BY created DESC').all()).results }; },
  'POST /lock': async (env, req, ip, b) => { await owner(env, req); const id = String(b.id), on = b.locked ? 1 : 0; await env.DB.batch([q(env, 'UPDATE users SET locked = ?1 WHERE id = ?2', on, id), ...(on ? [q(env, 'DELETE FROM sessions WHERE uid = ?1', id), q(env, 'DELETE FROM devices WHERE uid = ?1', id)] : [])]); return {}; },
  'POST /remove': async (env, req, ip, b) => { await owner(env, req); const id = String(b.id); await env.DB.batch([q(env, 'DELETE FROM sessions WHERE uid = ?1', id), q(env, 'DELETE FROM devices WHERE uid = ?1', id), q(env, 'DELETE FROM users WHERE id = ?1', id)]); return {}; },
};

export default {
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    let res;
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const f = routes[`${req.method} ${new URL(req.url).pathname}`]; if (!f) throw bad(404, 'notfound');
      if (!made) { await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))); made = true; }
      let b = {}; if (req.method === 'POST') { const t = await req.text(); if (t.length > (f === routes['POST /write'] ? 200000 : 4000)) throw bad(400, 'big'); try { b = JSON.parse(t || '{}') || {}; } catch { throw bad(400, 'json'); } }
      const o = await f(env, req, req.headers.get('CF-Connecting-IP') || '-', b);
      res = o instanceof Response ? o : Response.json(o);
    } catch (e) { if (!e.status) console.error(e.message); res = Response.json({ error: e.status ? e.code : 'server' }, { status: e.status || 500 }); }
    const h = new Headers(res.headers); for (const k in cors) h.set(k, cors[k]);
    return new Response(res.body, { status: res.status, headers: h });
  },
};
