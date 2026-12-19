/* Kho dữ liệu trên GitHub.
   Trang web này công khai nhưng KHÔNG chứa số liệu nào. Số liệu nằm ở một kho GitHub riêng tư (tên trang + "-du-lieu").
   - Mỗi người được cấp một mã truy cập. Không có mã thì GitHub không trả về dữ liệu.
   - Mã chỉ đọc: xem được. Mã có quyền ghi (của chủ kho): xem và sửa được. GitHub kiểm tra quyền, không phải trang này.
   - Mỗi lần lưu là một commit, nên xem lại và khôi phục được mọi phiên bản. */
const Store = (() => {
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
    const api = `https://api.github.com/repos/${g.owner}/${g.repo}`;
    let token = '', write1 = false, doc = null, sha = null, ls = {}, state = () => {}, chain = Promise.resolve();
    const call = async (url, o = {}) => {
      let r; try { r = await fetch(url, { cache: 'no-store', ...o, headers: { Accept: 'application/vnd.github+json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...o.headers } }); } catch { throw bad('offline'); }
      return r;
    };
    const fire = fresh => { for (const c in ls) ls[c](list(doc, c), fresh); };
    const read = async () => {
      if (!token) throw bad('login');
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
      catch (e) { if (e.code === 'expired') logout(); state(e.code || 'broken'); }
    });
    const write = op => (path, data) => { const run = async () => {
      if (!token) throw bad('login'); if (!write1) throw bad('denied');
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
      const old = token; token = t.trim();
      try {
        const r = await call(api); if (r.status === 401) throw bad('wrong'); if (!r.ok) throw bad(r.status === 404 || r.status === 403 ? 'noaccess' : 'offline');
        const d = await read();
        // Thử quyền ghi bằng một mẩu trống không gắn vào đâu: chỉ mã có quyền ghi mới được GitHub chấp nhận
        const w = await call(`${api}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: '', encoding: 'utf-8' }) });
        write1 = w.status === 201; doc = d;
      } catch (e) { token = old; throw e; }
      try { (keep ? localStorage : sessionStorage).setItem(KEY, token); } catch {}
      fire(true); state('');
    };
    const logout = () => { token = ''; sha = null; doc = null; write1 = false; try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} };
    const saved = () => { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch { return ''; } };
    const start = async onState => {
      state = onState; const t = saved();
      if (t) try { await login(t, !!localStorage.getItem(KEY)); } catch (e) { if (e.code === 'wrong' || e.code === 'noaccess') logout(); else token = t; state(e.code || 'broken'); }
      else state('login');
      setInterval(() => document.hidden || refresh(), 60000);
      document.addEventListener('visibilitychange', () => document.hidden || refresh());
    };
    return { listen(c, f) { ls[c] = f; }, put: write('put'), patch: write('patch'), del: write('del'), login, logout, start, refresh, can: () => !!token && write1, inside: () => !!token && !!doc, updated: () => doc?.updated || '', repo: g };
  };
  return { where, memory, github };
})();
