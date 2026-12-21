/* Kho dữ liệu trên GitHub.
   Trang web này công khai nhưng KHÔNG chứa số liệu nào. Số liệu nằm ở một kho GitHub riêng tư (tên trang + "-du-lieu").
   - Mọi người đăng nhập bằng username; máy lạ phải nhập pass công ty một lần. Máy chủ (may-chu/worker.js) kiểm tra rồi mới trả dữ liệu hoặc nhận thay đổi.
   - Chủ kho đăng nhập bằng mã GitHub có quyền ghi: xem và sửa được. GitHub kiểm tra quyền, không phải trang này.
   - Mỗi lần lưu là một commit, nên xem lại và khôi phục được mọi phiên bản. */
const Store = (() => {
  const SRV = 'https://khoan-vay.quanghuyforwork.workers.dev'; // địa chỉ máy chủ tài khoản
  const BR = 'main', FILE = 'data.json', KEY = 'byd-khoan-vay-ma';
  const where = () => {
    if (window.GH) return window.GH;
    const m = location.hostname.match(/^([\w-]+)\.github\.io$/i); if (!m) return null;
    const r = location.pathname.split('/').filter(Boolean)[0];
    return { owner: m[1], repo: (r && !r.endsWith('.html') ? r : 'khoan-vay') + '-du-lieu' };
  };
  const bad = (code, msg) => Object.assign(new Error(msg || code), { code });
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? o[k] : {}, b[k]) : b[k]; return o; };
  const enc = s => { const u = new TextEncoder().encode(s); let r = ''; for (let i = 0; i < u.length; i += 32768) r += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(r); };
  const dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  const blank = () => ({ banks: {}, loans: {}, settings: {}, updated: '' });
  const shape = d => { if (!d || typeof d !== 'object' || !d.loans || !d.banks) throw bad('broken'); return { ...blank(), ...d }; };
  // Áp một thay đổi lên bản dữ liệu
  const apply = (doc, { op, path, data }) => {
    const [c, id] = path.split('/'), d = structuredClone(doc);
    if (op === 'del') delete d[c][id];
    else if (op === 'put') d[c][id] = structuredClone(data);
    else { if (!d[c][id]) throw bad('gone'); d[c][id] = merge(d[c][id], structuredClone(data)); }
    return d;
  };

  const memory = () => { let doc = blank(); const ls = {}, fire = c => ls[c]?.(list(doc, c), true);
    const w = op => async (path, data) => { doc = apply(doc, { op, path, data }); doc.updated = new Date().toISOString(); fire(path.split('/')[0]); };
    return { listen(c, f) { ls[c] = f; fire(c); }, put: w('put'), patch: w('patch'), del: w('del'), updated: () => doc.updated, can: () => true, refresh: async () => {}, start: async () => { try { const r = await fetch('du-lieu-nhap.json', { cache: 'no-store' }); if (r.ok) { doc = shape(await r.json()); for (const c in ls) fire(c); } } catch {} } }; };
  const list = (doc, c) => Object.entries(doc[c]).map(([id, d]) => ({ ...d, id }));

  const github = g => {
    const srv = g.srv ?? SRV; let user = false, boss = '', name = '';
    const ask = async (path, body, t) => {
      let r; try { r = await fetch(srv + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: 'Bearer ' + t } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); } catch { throw bad('srvoff'); }
      const j = await r.json().catch(() => null); if (!r.ok) throw bad(({ expired: 'uexpired', login: 'ulogin', denied: 'udenied', server: 'srvoff', source: 'srvoff', setup: 'srvoff' })[j?.error] || j?.error || 'srvoff'); return j;
    };
    const api = `https://api.github.com/repos/${g.owner}/${g.repo}`;
    let token = '', write1 = false, doc = null, sha = null, ls = {}, state = () => {}, chain = Promise.resolve();
    const call = async (url, o = {}) => {
      let r; try { r = await fetch(url, { cache: 'no-store', ...o, headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...o.headers } }); } catch { throw bad('offline'); }
      return r;
    };
    const fire = fresh => { for (const c in ls) ls[c](list(doc, c), fresh); };
    const read = async () => {
      if (!token) throw bad('login');
      if (user) return shape(await ask('/data', null, token));
      const r = await call(`${api}/contents/${FILE}?ref=${BR}`);
      if (r.status === 401) throw bad('expired'); if (r.status === 404 || r.status === 403) throw bad('nodata'); if (!r.ok) throw bad('offline');
      const j = await r.json(); let t = j.content;
      if (!t || j.encoding !== 'base64') { const b = await call(`${api}/git/blobs/${j.sha}`); if (!b.ok) throw bad('offline'); t = (await b.json()).content; }
      sha = j.sha; return shape(JSON.parse(dec(t)));
    };
    const refresh = () => chain = chain.catch(() => {}).then(async () => {
      if (!token) return;
      try { const d = await read(); if (doc && d.updated < doc.updated) return state(''); // bản nhớ đệm cũ hơn bản đang có
        const same = doc && JSON.stringify(d) === JSON.stringify(doc); doc = d; if (!same) fire(true); state(''); }
      catch (e) { if (e.code === 'expired' || e.code === 'uexpired') logout(); state(e.code || 'broken'); }
    });
    const write = op => (path, data) => { const run = async () => {
      if (!token) throw bad('login');
      if (user) { let j; try { j = await ask('/write', { op, path, data }, token); } catch (e) { if (e.code === 'uexpired') { logout(); state(e.code); } throw e; } doc = shape(j.doc); fire(true); state(''); return; } if (!write1) throw bad('denied');
      for (let i = 0; i < 4; i++) {
        if (!sha || i) doc = await read();
        const next = apply(doc, { op, path, data }); next.updated = new Date().toISOString();
        const r = await call(`${api}/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message: 'Cập nhật dữ liệu khoản vay', branch: BR, sha, content: enc(JSON.stringify(next, null, 1)) }) });
        if (r.ok) { sha = (await r.json()).content.sha; doc = next; fire(true); state(''); return; }
        if (r.status === 401) throw bad('expired');
        if (r.status === 403 || r.status === 404) throw bad('denied');
        if (r.status !== 409 && r.status !== 422) throw bad('offline');
        await new Promise(f => setTimeout(f, 300 * (i + 1)));      // có bản mới hơn: đọc lại rồi áp thay đổi lên bản mới
      }
      throw bad('offline');
    }; const p = chain.catch(() => {}).then(run); chain = p.catch(() => {}); return p; };
    const login = async (t, keep) => {
      const old = token, ou = user; token = t.trim(); user = false;
      try {
        const r = await call(api); if (r.status === 401) throw bad('wrong'); if (!r.ok) throw bad(r.status === 404 || r.status === 403 ? 'noaccess' : 'offline');
        const d = await read();
        // Thử quyền ghi bằng một mẩu trống không gắn vào đâu: chỉ mã có quyền ghi mới được GitHub chấp nhận
        const w = await call(`${api}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: '', encoding: 'utf-8' }) });
        write1 = w.status === 201; doc = d; name = '';
      } catch (e) { token = old; user = ou; throw e; }
      keepIt(keep);
    };
    const WHO = KEY + '-ten';
    const keepIt = keep => { try { const k = keep ? localStorage : sessionStorage; k.setItem(KEY, (user ? 'u:' : '') + token); if (name) k.setItem(WHO, name); } catch {} fire(true); state(''); };
    const enter = async (t, keep, who = '') => { // vào bằng phiên của tài khoản xem
      const old = token, ou = user; token = t; user = true; write1 = true;
      try { doc = await read(); } catch (e) { token = old; user = ou; throw e; }
      name = who; keepIt(keep);
    };
    // Máy quen: mỗi username có một khóa riêng trên máy này, đăng xuất vẫn giữ
    const DEV = KEY + '-may', devs = () => { try { return JSON.parse(localStorage.getItem(DEV)) || {}; } catch { return {}; } };
    const setDev = (u, t) => { const d = devs(); if (t) d[u] = t; else delete d[u]; try { localStorage.setItem(DEV, JSON.stringify(d)); } catch {} };
    const signin = async (username, code, keep) => {
      if (code) { const r = await ask('/login', { username, code, keep }); if (r.dev) setDev(username, r.dev); return enter(r.token, keep, username); }
      const dev = devs()[username]; if (!dev) throw bad('needpass');
      let r; try { r = await ask('/login', { username, dev }); } catch (e) { if (e.code === 'needpass') setDev(username, ''); throw e; }
      return enter(r.token, true, username);
    };
    const signup = async (username, code, keep) => { const r = await ask('/signup', { username, code, keep }); if (r.dev) setDev(username, r.dev); return enter(r.token, keep, username); };
    const known = () => Object.keys(devs());
    // Việc của chủ kho: chứng minh quyền ghi bằng một mẩu chứa số ngẫu nhiên, không gửi mã GitHub cho máy chủ
    const admin = async (path, body) => {
      if (!write1 || user) throw bad('denied');
      for (let i = 0; ; i++) {
        if (!boss) { const { nonce } = await ask('/nonce', {}); const r = await call(`${api}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: 'khoan-vay:' + nonce, encoding: 'utf-8' }) }); if (r.status !== 201) throw bad('denied'); boss = (await ask('/owner', { sha: (await r.json()).sha })).token; }
        try { return await ask(path, body, boss); } catch (e) { boss = ''; if (e.code !== 'uexpired' || i) throw e; }
      }
    };
    const logout = () => { if (user && token) ask('/logout', {}, token).catch(() => {}); user = false; boss = ''; token = ''; name = ''; sha = null; doc = null; write1 = false; try { for (const k of [localStorage, sessionStorage]) { k.removeItem(KEY); k.removeItem(WHO); } } catch {} };
    const saved = () => { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch { return ''; } };
    const start = async onState => {
      state = onState; const t = saved();
      if (t) try { const k = !!localStorage.getItem(KEY); if (t.startsWith('u:')) await enter(t.slice(2), k, sessionStorage.getItem(WHO) || localStorage.getItem(WHO) || ''); else await login(t, k); } catch (e) { if (['wrong', 'noaccess', 'uexpired'].includes(e.code)) logout(); else { user = write1 = t.startsWith('u:'); token = user ? t.slice(2) : t; } state(e.code || 'broken'); }
      else state('login');
      setInterval(() => document.hidden || refresh(), 60000);
      document.addEventListener('visibilitychange', () => document.hidden || refresh());
    };
    return { listen(c, f) { ls[c] = f; }, put: write('put'), patch: write('patch'), del: write('del'), login, signin, signup, known, admin, logout, start, refresh, can: () => !!token && write1, owner: () => !!token && write1 && !user, who: () => !token ? '' : user ? name : write1 ? 'Chủ kho' : '', inside: () => !!token && !!doc, updated: () => doc?.updated || '', repo: g };
  };
  return { where, memory, github };
})();
