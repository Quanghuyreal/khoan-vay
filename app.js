/* Giao diện. Dữ liệu: banks/{id}, loans/{id} (xe, phí, phiếu trả, nhật ký nằm trong khoản vay), settings/main.
   Phải đăng nhập mới xem được; chỉ mã có quyền ghi mới sửa được (xem store.js). */
{
const C = Core, { fmt, vn } = C, $ = s => document.querySelector(s), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { return ''; } };
// Giao diện sáng/tối: chưa chọn thì theo máy
const theme = t => { if (t) LS('byd-theme', t); const x = LS('byd-theme'); if (x === 'light' || x === 'dark') document.documentElement.dataset.theme = x; return x || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
theme();
const DW = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const wd = s => `${DW[C.dow(s)]}, ${vn(s)}`;
const dec = (n, k) => n.toFixed(k).replace(/\.?0+$/, '').replace('.', ',');
const short = n => n >= 1e9 ? dec(n / 1e9, 2) + ' tỷ' : n >= 1e6 ? dec(n / 1e6, 1) + ' triệu' : fmt(n) + ' đ';
const digits = s => +String(s).replace(/\D/g, '') || 0;
const pct = s => { const t = String(s ?? '').trim().replace(',', '.'); return /^\d+(\.\d{1,4})?$/.test(t) ? +t : NaN; };
const TYPE = { xe: 'Vay nhập xe', vld: 'Vay vốn lưu động', tdh: 'Vay trung, dài hạn' };
const RS = { '': 'Không', A: 'Điều chỉnh kỳ hạn lần đầu', B: 'Gia hạn nợ lần đầu', 2: 'Cơ cấu lần thứ hai', 3: 'Cơ cấu lần thứ ba trở lên' };
const FEE = { upas: 'Phí UPAS', lc: 'Phí mở L/C', gn: 'Phí giải ngân', tt: 'Phí chuyển tiền', tn: 'Phí trả nợ trước hạn', bh: 'Phí bảo hiểm', khac: 'Phí khác' };
const feeSum = l => C.liveFees(l).reduce((t, f) => t + f.amount, 0) + C.livePays(l).reduce((t, p) => t + (p.penalty || 0), 0);
// Màu cố định cho từng dòng xe và từng ngân hàng; luôn kèm chữ
const MOD = { dolphin: 1, 'sealion 5': 2, 'sealion 6': 3, 'atto 2': 4, 'atto 3': 5, 'byd m6': 6, m6: 6, seal: 7 };
const mod = (m, n) => `<span class="mod k${MOD[(m || '').trim().toLowerCase()] || 0}">${n ? n + ' ' : ''}${esc(m || 'Chưa rõ dòng xe')}</span>`;
// Ngân hàng thêm sau nhận màu theo thứ tự tạo (id tăng theo thời gian), nên thêm ngân hàng mới không làm đổi màu cũ
const bkc = id => { if (id === 'vietin') return 'b1'; if (id === 'bidv') return 'b2'; const i = S.banks.map(b => b.id).filter(x => x !== 'vietin' && x !== 'bidv').sort().indexOf(id); return i < 0 ? 'b0' : 'b' + (3 + i % 4); };
const bk = id => `<span class="bk ${bkc(id)}">${esc(bankName(id))}</span>`;
const mods = cs => { const m = {}; for (const c of cs) (m[(c.model || '').trim().toLowerCase()] ||= { t: c.model, n: 0 }).n++; return Object.values(m).map(x => mod(x.t, x.n)).join(' '); };
const carNo = l => { const c = C.liveCars(l), h = c.filter(x => x.vin), m = c.length - h.length; return (c.length ? `<div class="mods">${mods(c)}</div>` : '') + (h.length ? `<span class="vin">${esc(h[0].vin)}</span>${h.length > 1 ? `<small>và ${h.length - 1} xe khác</small>` : ''}` : '') + (m || !c.length ? `<small class="${l.c?.closed ? '' : 'miss'}">${l.c?.closed ? 'File không ghi số xe' : m ? `Thiếu số ${m} xe` : 'Thiếu số xe'}</small>` : ''); };
const intCell = l => l.c.closed ? (l.i.paid ? `0<small>đã trả ${fmt(l.i.paid)}</small>` : '0') : l.check?.rate ? 'Chưa rõ lãi suất' : `<b>${fmt(l.i.now)}</b><small>hết hạn ${fmt(l.i.end)}</small>${l.i.paid ? `<small>đã trả ${fmt(l.i.paid)}</small>` : ''}${l.i.known ? '' : '<small class="wrn">chưa rõ đã trả chưa</small>'}`;
const paidList = l => { const p = l.c.pays.filter(x => x.principal > 0), row = x => `<span class="pd"><span>${vn(x.date)}</span> <span>${fmt(x.principal)}</span></span>`; return (p.length ? p.slice(-3).reverse().map(row).join('') + (p.length > 3 ? `<small>và ${p.length - 3} lần trước</small>` : '') : '<span class="sm">Chưa trả gốc</span>'); };
const rateText = l => l.check?.rate ? 'chưa rõ lãi suất' : dec(C.rateAt(l, S.now), 4) + '%';
const dueText = l => vn(l.due) + (l.check?.due ? ' (tạm tính)' : '');
const startText = l => vn(l.start) + (l.check?.start ? ' (tạm tính)' : '');
const tag = g => g ? `<span class="tag t${g}">Nhóm ${g}</span>` : '<span class="tag">Đã tất toán</span>';

const S = { loans: [], banks: [], set: {}, got: {}, fresh: {}, now: C.today(), view: 'tong-quan', q: '', fb: '', cq: '', cs: 'in', cm: '', ck: '', hz: 30, sort: 'next', gon: LS('byd-gon') === '1', fold: new Set(), askS: '', lq: '', f: null, store: null, dead: '', mine: new Set() };
const EDIT = new Set(['newloan', 'newbank', 'editbank', 'delbank', 'edit', 'pay', 'save', 'void', 'del', 'undel', 'sold', 'users', 'lock', 'rmuser']);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Kho dữ liệu ----------
const errText = e => ({ ulogin: 'Pass công ty chưa đúng.', nouser: 'Chưa có username này. Bấm tạo tài khoản.', used: 'Ngân hàng này còn khoản vay nên không xóa được.', busy: 'Nhiều người đang lưu cùng lúc. Bấm lưu lại.', readonly: 'Máy chủ chưa được cấp quyền sửa. Báo chủ kho.', shape: 'Dữ liệu gửi đi không hợp lệ, chưa lưu.', locked: 'Tài khoản này đang bị khóa. Hỏi người quản lý.', uexpired: 'Hết phiên đăng nhập hoặc tài khoản đã bị khóa. Đăng nhập lại.', udenied: 'Không xác nhận được quyền quản lý. Thử lại.', code: 'Pass công ty chưa đúng.', many: 'Nhập sai quá nhiều lần. Thử lại sau ít nhất một giờ.', taken: 'Username này đã có. Nếu là của bạn thì bấm đăng nhập, nếu không thì chọn tên khác.', username: 'Username cần 3 đến 30 ký tự: chữ thường không dấu, số, dấu chấm, gạch.', empty: 'Nhập đủ các ô.', full: 'Đã đủ số tài khoản cho phép. Hỏi người quản lý.', srvoff: 'Không kết nối được máy chủ tài khoản. Thử lại sau ít phút.', login: 'Hết phiên đăng nhập. Đăng nhập lại rồi bấm lưu.', expired: 'Mã truy cập đã hết hạn hoặc bị thu hồi. Đăng nhập lại.', wrong: 'Mã truy cập không đúng.', denied: 'Tài khoản này chỉ được xem, không được sửa.', noaccess: 'Mã này không được cấp quyền xem dữ liệu.', gone: 'Khoản vay này không còn trong dữ liệu.', nodata: 'Chưa tìm thấy dữ liệu trên GitHub.', offline: 'Không kết nối được GitHub. Kiểm tra mạng rồi bấm lại.' }[e?.code] || 'Không lưu được. Bấm lại sau ít phút.');
const logOf = a => ({ log: { [uid()]: { t: new Date().toISOString(), a } } });

const calcAll = () => {
  const opt = { holidays: S.set.holidays || [], penalty: S.set.penalty || 150 };
  S.L = S.loans.filter(l => !l.deleted).map(l => { const cars = C.splitCars(l); return { ...l, cars, c: C.calc(l, S.now, opt) }; }); S.opt = opt;
  for (const l of S.L) { l.a = C.around(l, S.L); l.i = C.accrued(l, l.c, S.now); }
  S.dups = C.dups(S.L);
};
const bankName = id => S.banks.find(b => b.id === id)?.name || 'Ngân hàng đã xóa';
const bankGroup = id => Math.max(0, ...S.L.filter(l => l.bank === id).map(l => l.c.group));
const obText = o => o.kind === 'g' ? 'Gốc' : `Lãi ${vn(o.start)} – ${vn(o.due)}`;
const openObs = () => S.L.flatMap(l => l.c.open.map(o => ({ ...o, l }))).sort((a, b) => a.safe < b.safe ? -1 : a.safe > b.safe ? 1 : a.due < b.due ? -1 : 1);
const inText = o => o.days ? `<span class="bad">Quá hạn ${o.days} ngày</span>` : o.inDays === 0 ? '<span class="bad">Đến hạn hôm nay</span>' : o.safeIn <= 0 ? `<span class="bad">Trả ngay hôm nay</span>` : `<span class="${o.safeIn <= 3 ? 'bad' : o.safeIn <= 7 ? 'wrn' : ''}">Còn ${o.safeIn} ngày</span>`;

// ---------- Màn hình ----------
const ready = () => S.got.loans && S.got.banks && S.got.settings;
const seenAt = () => { try { return localStorage.getItem('bid-seen') || ''; } catch { return ''; } };
const events = () => S.loans.flatMap(l => Object.values(l.log || {}).map(e => ({ ...e, l }))).sort((a, b) => a.t < b.t ? 1 : -1);
const when = t => { const d = new Date(t); return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d); };

// Chỉ vẽ lại khi có thay đổi, để menu đang mở không tự đóng
const setAcc = h => { const e = $('#acc'); if (e.dataset.v !== h) { e.innerHTML = h; e.dataset.v = h; } };
const shut = () => { const m = $('#menu'); if (m) m.open = false; };
const render = () => {
  document.body.classList.toggle('can', !!S.edit);
  $('#conn').innerHTML = S.local ? '<p class="note">Bản chạy thử trên máy, dữ liệu mất khi đóng trang.</p>' : S.err ? `<p class="note e">${S.err === 'nodata' ? 'Không đọc được dữ liệu. Tài khoản có thể đã bị thu hồi quyền.' : S.err === 'expired' ? 'Mã truy cập đã hết hạn hoặc bị thu hồi. Hỏi người quản lý để nhận mã mới.' : S.err === 'uexpired' ? 'Hết phiên đăng nhập hoặc tài khoản đã bị khóa. Đăng nhập lại.' : S.err === 'srvoff' || S.err === 'many' ? 'Không kết nối được máy chủ tài khoản. Số liệu trên màn hình có thể đã cũ.' : S.err === 'broken' ? 'Tệp dữ liệu bị lỗi. Chưa dùng số liệu trên trang để quyết định trả nợ.' : 'Không kết nối được GitHub. Số liệu trên màn hình có thể đã cũ.'}</p>` : '';
  if (!S.local && !S.store.inside()) { // chưa đăng nhập: không có số liệu nào trên màn hình
    S.got = {}; S.loans = []; S.banks = []; S.set = {}; S.L = []; S.shown = ''; if (S.f && S.f.type !== 'login') { S.f = null; dlg.close(); }
    $('#nav').innerHTML = ''; $('#ink').style.width = 0; $('#hero').hidden = true; $('#hero').innerHTML = ''; $('#upd').textContent = '';
    if (!['offline', 'nodata', 'expired', 'broken', 'uexpired', 'srvoff'].includes(S.err)) $('#conn').innerHTML = '';
    setAcc(''); $('#view').innerHTML = `<div class="gate pan">${CAR}<h1>BYD SÔNG LAM</h1><p>Dữ liệu nội bộ. Chỉ người có tài khoản mới xem được.</p><div class="bar" style="justify-content:center"><button class="p" data-act="login">Đăng nhập</button><button data-act="signup">Tạo tài khoản</button></div></div>`; return;
  }
  const bell = n => `<button class="s" data-act="remind" title="Kỳ quá hạn hoặc phải trả trong 7 ngày, gốc đến hạn trong 30 ngày, hạn mức sắp hết">Nhắc nhở${n ? ` <i>${n}</i>` : ''}</button>`;
  const out = S.local ? '' : `${S.edit ? '' : '<span>Chỉ xem</span>'}<button class="s" data-act="logout">Đăng xuất</button>`;
  if (!ready()) setAcc(out);
  const up = S.store?.updated(); $('#upd').textContent = up ? `Dữ liệu cập nhật lúc ${when(up)}.` : '';
  if (!ready()) { $('#hero').hidden = true; if (S.err) $('#view').innerHTML = ''; return; }
  calcAll();
  const due = openObs(), unseen = events().filter(e => e.t > seenAt() && /^Thêm khoản vay/.test(e.a)).length;
  const N = [['tong-quan', 'Tổng quan'], ['khoan-vay', 'Khoản vay'], ['xe', 'Xe thế chấp'], ['ngan-hang', 'Ngân hàng']], M = [['tinh-hinh', 'Tình hình khoản vay'], ['nhat-ky', 'Nhật ký', S.view === 'nhat-ky' ? 0 : unseen], ['cai-dat', 'Nhắc hạn, sao lưu']];
  const link = ([h, t, n]) => `<a href="#${h}"${S.view === h ? ' aria-current="page"' : ''}>${t}${n ? `<i>${n}</i>` : ''}</a>`, mn = M.reduce((t, x) => t + (x[2] || 0), 0), who = S.store?.who?.() || '';
  $('#nav').innerHTML = N.map(link).join('');
  setAcc(`${bell(reminders().n)}${out}<details id="menu"${M.some(x => x[0] === S.view) ? ' class="on"' : ''}><summary>Menu${mn ? `<i>${mn}</i>` : ''}</summary><div>${who ? `<p class="sm" style="margin:6px 12px">Đang dùng: <b>${esc(who)}</b></p>` : ''}${M.map(link).join('')}<a href="#" role="button" data-act="theme">${theme() === 'dark' ? 'Chuyển nền sáng' : 'Chuyển nền tối'}</a></div></details>`);
  const cur = $('#nav [aria-current]'); if (cur && S.navAt !== S.view) { S.navAt = S.view; $('#navw').scrollTo({ left: cur.offsetLeft - 40, behavior: calm ? 'auto' : 'smooth' }); }
  $('#hero').hidden = S.view !== 'tong-quan';
  const a = document.activeElement, keep = a?.id && $('#view').contains(a) ? [a.id, a.selectionStart] : 0;
  const go = S.shown !== S.view; S.shown = S.view; $('#view').classList.toggle('enter', go); $('#hero').classList.toggle('enter', go);
  $('#view').innerHTML = { 'tong-quan': vHome, 'tinh-hinh': vState, 'khoan-vay': vLoans, xe: vCars, 'ngan-hang': vBanks, 'nhat-ky': vLog, 'cai-dat': vSet }[S.view](due);
  if (keep) { const e = document.getElementById(keep[0]); e?.focus({ preventScroll: true }); if (keep[1] != null && e?.setSelectionRange) try { e.setSelectionRange(keep[1], keep[1]); } catch {} }
  if (go) { if (!calm && S.view === 'tong-quan') countUp(); }
  ink();
  if (S.view === 'nhat-ky') try { localStorage.setItem('bid-seen', new Date().toISOString()); } catch {}
};

// Số chạy lên khi mở trang, luôn dừng đúng số thật
const countUp = () => document.querySelectorAll('#hero [data-n]').forEach(e => { const n = +e.dataset.n, t0 = performance.now(), end = e.textContent, go = t => { if (!e.isConnected) return; const k = Math.min(1, (t - t0) / 700); e.textContent = k < 1 ? short(Math.round(n * (1 - (1 - k) ** 3))) : end; if (k < 1) requestAnimationFrame(go); }; if (n) { requestAnimationFrame(go); setTimeout(() => { if (e.isConnected) e.textContent = end; }, 900); } });
// Gạch chân trượt theo mục đang mở
const ink = () => { const a = $('#nav [aria-current]'), i = $('#ink'); if (!a && i) i.style.width = 0; if (a && i) { i.style.width = a.offsetWidth + 'px'; i.style.transform = `translateX(${a.offsetLeft}px)`; } };
addEventListener('resize', () => ink()); document.fonts?.ready.then(() => ink()); document.fonts?.addEventListener('loadingdone', () => ink());
const CAR = '<svg viewBox="0 0 92 36" aria-hidden="true"><path d="M4 25c0-6 3-8 10-9l9-1c6-6 12-10 22-10h9c9 0 14 4 20 10l9 2c5 1 6 4 6 8v2H4z" fill="#fff"/><path d="M28 15c5-5 9-7 17-7h2v7zM51 8h4c6 0 10 3 14 7H51z" fill="#2b3138"/><path d="M83 18l5 2v2h-5z" fill="#ffd27a"/><path d="M4 20h4v3H4z" fill="#ff5a4d"/><g class="wh"><circle cx="22" cy="27" r="7" fill="#1b1f24"/><path d="M22 22v10M17 27h10" stroke="#cfd5db" stroke-width="2"/></g><g class="wh"><circle cx="70" cy="27" r="7" fill="#1b1f24"/><path d="M70 22v10M65 27h10" stroke="#cfd5db" stroke-width="2"/></g></svg>';
// Cộng số phải trả theo từng ngân hàng, theo thứ tự ngân hàng trong danh sách
const byBank = x => { const m = new Map(); for (const o of x) { const b = m.get(o.l.bank) || { id: o.l.bank, s: 0, x: [] }; b.s += o.left; b.x.push(o); m.set(o.l.bank, b); } const at = id => S.banks.findIndex(b => b.id === id); return [...m.values()].sort((a, b) => at(a.id) - at(b.id)); };
const bankSums = (x, f) => `<span class="bs">${byBank(x).map(b => `<span>${bk(b.id)} <em>${f(b.s)}</em></span>`).join('')}</span>`;
// Con đường: xe là hôm nay, mỗi cọc là một đợt phải trả; đợt gần nhất và 3 đợt sau đó, cọc cách đều nhau
const road = due => { const m = new Map(); for (const o of due) { const k = o.days ? '' : o.safeIn <= 0 ? S.now : o.safe, x = m.get(k) || { s: 0, x: [], d: o.safeIn, late: 0 }; x.s += o.left; x.x.push(o); x.late = Math.max(x.late, o.days || 0); m.set(k, x); }
  return `<div class="road"><span class="car">${CAR}<b>${vn(S.now).slice(0, 5)}</b><small>Hôm nay</small></span>${[...m].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(0, 4).map(([k, x], i) => `<button type="button" class="pin${x.late || k === S.now ? ' late' : x.d <= 3 ? ' hot' : ''}" data-act="goday" data-k="${x.x[0].days ? x.x[0].due : x.x[0].safe}" data-d="${x.d}"${x.x.every(o => o.l === x.x[0].l) ? ` data-id="${esc(x.x[0].l.id)}"` : ''} style="left:${26 + i * 21}%;animation-delay:${.25 + i * .07}s" title="${k ? wd(k) : 'Quá hạn'}: ${x.x.length} kỳ, ${fmt(x.s)} đ. Bấm để xem"><i></i><b>${k ? vn(k).slice(0, 5) : 'Quá hạn'}</b><strong>${short(x.s)}</strong><small>${x.late ? `${x.late} ngày` : k === S.now ? 'trả hôm nay' : `còn ${x.d} ngày`}</small>${bankSums(x.x, short)}</button>`).join('')}</div>`; };

// Mỗi ngày phải trả là một thẻ: ô lịch, tổng tiền trong ngày, rồi từng khế ước
const obRow = o => `<li class="ob ${bkc(o.l.bank)}"><div><button class="l code" data-act="detail" data-id="${esc(o.l.id)}">${esc(o.l.code)}</button>${bk(o.l.bank)}</div><div>${carNo(o.l)}</div><div><b>${o.kind === 'g' ? 'Trả gốc' : 'Trả lãi'}</b><small>${o.kind === 'g' ? `đến hạn ${vn(o.due)}` : `${vn(o.start)} – ${vn(o.due)}`}</small>${o.off && !o.days ? `<small>Đến hạn ${vn(o.due)}, trùng ${o.off}</small>` : ''}${o.days && o.l.c.jump ? `<small class="bad">Lên nhóm ${o.l.c.jump.group} ngày ${vn(o.l.c.jump.date)}</small>` : ''}</div><div class="r"><strong>${fmt(o.left)} đ</strong>${o.kind === 'l' && !o.paid ? '<small>tạm tính</small>' : ''}</div><button class="s" data-act="pay" data-id="${esc(o.l.id)}" data-k="${esc(o.key)}">Ghi trả</button></li>`;
const vDue = due => {
  const sum = x => x.reduce((t, o) => t + o.left, 0), m = new Map();
  for (const o of due) if (o.safeIn <= S.hz) { const k = o.days ? o.due : o.safe; m.has(k) ? m.get(k).push(o) : m.set(k, [o]); }
  const blind = S.L.filter(l => !l.c.closed && !l.i.known), g = [...m].sort((a, b) => a[0] < b[0] ? -1 : 1);
  return `<div class="bar"><h2>Việc phải trả</h2><select id="hz" aria-label="Khoảng thời gian">${[30, 60, 90, 3650].map(n => `<option value="${n}"${S.hz === n ? ' selected' : ''}>${n > 999 ? 'Tất cả các kỳ' : `Trong ${n} ngày`}</option>`).join('')}</select><button data-act="report">Xuất báo cáo Excel</button><button class="p" data-act="newloan">Thêm khoản vay</button></div>
${blind.length ? `<p class="note">Danh sách chưa gồm tiền lãi của ${blind.length} khoản (${[...new Set(blind.map(l => esc(bankName(l.bank))))].join(', ')}) vì chưa có ngày trả lãi.</p>` : ''}
${g.map(([k, x]) => { const late = x.some(o => o.days), n = Math.min(...x.map(o => o.safeIn)); return `<section id="ngay-${k}" tabindex="-1" class="day ${late || n <= 3 ? 'u3' : n <= 7 ? 'u2' : 'u1'}"><div class="cal"><span>Tháng ${+k.slice(5, 7)}</span><b>${+k.slice(8)}</b><small>${k.slice(0, 4)}</small></div><div class="dayb"><div class="dayh"><h3>${DW[C.dow(k)]}${x.length > 1 ? `, ${x.length} kỳ` : ''}</h3>${inText(x[0])}<strong>${fmt(sum(x))} đ</strong></div>${byBank(x).map(b => `<div class="bh ${bkc(b.id)}">${bk(b.id)}<span>${b.x.length} kỳ</span><strong>${fmt(b.s)} đ</strong></div><ul>${b.x.map(obRow).join('')}</ul>`).join('')}</div></section>`; }).join('') || `<div class="pan"><p>${S.hz > 999 ? 'Không còn kỳ nào phải trả.' : `Không có kỳ nào phải trả trong ${S.hz} ngày tới.`}</p></div>`}`;
};

const vHome = due => {
  const H = $('#hero'), od = due.filter(o => o.days), now0 = due.filter(o => !o.days && o.safeIn <= 0), near = due.length ? due.filter(o => o.safe === due[0].safe) : [];
  const sum = x => x.reduce((t, o) => t + o.left, 0), op = S.L.filter(l => !l.c.closed), top = Math.max(0, ...op.map(l => l.c.group));
  const m30 = due.filter(o => o.safeIn <= 30);
  H.className = od.length || now0.length ? 'bad' : '';
  const jump = op.map(l => l.c.jump).filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  const t = !S.L.length ? 'Chưa có khoản vay nào' : od.length ? `${new Set(od.map(o => o.l.id)).size} khoản vay đang quá hạn ${short(sum(od))}` : now0.length ? `Phải trả ${short(sum(now0))} ngay hôm nay` : due.length ? 'Các kỳ phải trả tiếp theo' : 'Không còn kỳ nào phải trả';
  const p = od.length ? (jump ? `Sớm nhất nhảy lên nhóm ${jump.group} vào ${wd(jump.date)} nếu chưa trả.` : 'Trả ngay và giữ chứng từ.') : now0.length ? 'Trả ngay trong hôm nay để không bị quá hạn.' : due[0] ? `<span>Kỳ gần nhất</span><b>${wd(due[0].safe)}</b><strong>${fmt(sum(near))} đ</strong>${bankSums(near, n => fmt(n) + ' đ')}` : 'Mọi khoản vay bạn nhập sẽ được theo dõi hạn trả tại đây.';
  H.innerHTML = `<div class="in"><div class="ht"><h1>${t}</h1><p>${p}</p></div>${S.L.length ? road(due) : ''}<div class="fig"><div><span>Tổng dư nợ gốc</span><strong data-n="${op.reduce((t, l) => t + l.c.balance, 0)}">${short(op.reduce((t, l) => t + l.c.balance, 0))}</strong><small>${fmt(op.reduce((t, l) => t + l.c.balance, 0))} đ</small></div><div><span>Phải trả đến hết 30 ngày tới</span><strong data-n="${sum(m30)}">${short(sum(m30))}</strong><small>${fmt(sum(m30))} đ</small>${m30.length ? bankSums(m30, n => fmt(n) + ' đ') : ''}</div><div><span>Khoản đang vay</span><strong>${op.length}</strong><small>${carList().filter(c => c.st !== 'paid').length} xe chưa trả nợ</small></div>${top > 1 ? `<div><span>Nhóm nợ cao nhất (ước tính)</span><strong>Nhóm ${top}</strong></div>` : `<div><span>Lãi chưa trả đến hôm nay</span><strong>${short(op.reduce((t, l) => t + l.i.now, 0))}</strong><small>${fmt(op.reduce((t, l) => t + l.i.now, 0))} đ</small>${op.some(l => !l.i.known) ? '<small>gồm khoản chưa rõ đã trả</small>' : ''}</div>`}</div></div>`;
  if (!S.L.length) return `<div class="pan emp"><h2>Bắt đầu theo dõi</h2><ol><li>Thêm ngân hàng đang cho đại lý vay, kèm hạn mức và ngày trả lãi hằng tháng.</li><li>Nhập từng khế ước nhận nợ: ngày giải ngân, ngày đến hạn, số tiền, lãi suất và số từng xe.</li><li>Mỗi khi ngân hàng thu tiền, bấm Ghi trả để cập nhật dư nợ và nhóm nợ.</li></ol><div class="bar">${S.banks.length ? '<button class="p" data-act="newloan">Thêm khoản vay</button>' : '<button class="p" data-act="newbank">Thêm ngân hàng</button>'}</div></div>`;
  return vDue(due) + vCharts(due);
};

// Hai biểu đồ ở Tổng quan
const vCharts = due => {
  const op = S.L.filter(l => !l.c.closed).sort((a, b) => a.due < b.due ? -1 : 1);
  const mon = {}; for (const o of due) if (o.kind === 'g') { const k = o.due < S.now ? 'Quá hạn' : o.due.slice(0, 7), m = mon[k] ||= { s: 0, b: {} }; m.s += o.left; m.b[o.l.bank] = (m.b[o.l.bank] || 0) + o.left; }
  const mk = Object.keys(mon).sort((a, b) => a === 'Quá hạn' ? -1 : b === 'Quá hạn' ? 1 : a < b ? -1 : 1), more = mk.splice(8), mx = Math.max(1, ...mk.map(k => mon[k].s));
  return `<div class="two"><div><h2 class="sub">Còn bao lâu đến hạn trả gốc</h2><div class="pan terms">${op.map(l => { const d = C.diff(S.now, l.due), all = Math.max(1, C.diff(l.start, l.due)), p = Math.max(0, Math.min(100, (all - d) / all * 100)); return `<div class="tm ${bkc(l.bank)}"><div><button class="l code" data-act="detail" data-id="${esc(l.id)}">${esc(l.code)}</button>${bk(l.bank)}</div><div class="ti"><span class="trk" role="img" aria-label="Đã qua ${Math.floor(p)}% thời hạn vay"><i style="width:${p}%"></i></span><span class="pd"><small>${vn(l.start)}</small><small>${vn(l.due)}</small></span></div><b class="${d <= 7 ? 'bad' : d <= 30 ? 'wrn' : ''}">${d < 0 ? `Quá ${-d} ngày` : d ? `Còn ${d} ngày` : 'Hôm nay'}${l.check?.due || l.check?.start ? '<small>hạn tạm tính</small>' : ''}</b><strong class="r">${fmt(l.c.balance)} đ</strong></div>`; }).join('') || '<p>Không còn khoản nào đang vay.</p>'}</div></div>
<div><h2 class="sub">Gốc đến hạn theo tháng</h2><div class="pan bars">${mk.map(k => `<div><span${k === 'Quá hạn' ? ' class="bad"' : ''}>${k === 'Quá hạn' ? k : k.split('-').reverse().join('/')}</span><span><span class="trk">${Object.entries(mon[k].b).map(([b, v]) => `<i class="${bkc(b)}" style="width:${v / mx * 100}%" title="${esc(bankName(b))}: ${fmt(v)} đ"></i>`).join('')}</span><span class="leg">${Object.entries(mon[k].b).map(([b, v]) => `<small class="${bkc(b)}">${esc(bankName(b))} ${short(v)}</small>`).join('')}</span></span><b class="r">${short(mon[k].s)}</b></div>`).join('') || '<p>Không còn dư nợ gốc.</p>'}${more.length ? `<p class="sm">Còn ${more.length} tháng sau đó, tổng ${short(more.reduce((t, k) => t + mon[k].s, 0))}.</p>` : ''}</div></div></div>`;
};

// Tình hình khoản vay, mở từ menu
const vState = () => {
  const op = S.L.filter(l => !l.c.closed);
  const ev = events().filter(e => /^Thêm khoản vay/.test(e.a) && !e.l.deleted).slice(0, 5), sold = carList().filter(c => c.st === 'sold');
  return `<div class="bar"><h2>Tình hình khoản vay</h2><button class="p" data-act="newloan">Thêm khoản vay</button></div>
${(x => x.length ? `<details class="note"><summary><b>${x.length} khoản đang vay còn thiếu thông tin, ${x.reduce((t, l) => t + C.liveCars(l).filter(c => !c.vin).length, 0)} xe chưa có số.</b> Bấm để xem</summary><ul>${x.map(l => `<li><button class="l" style="padding:0;min-height:0" data-act="detail" data-id="${esc(l.id)}">${esc(l.code)}</button>: ${esc(C.gaps(l).join(' '))}</li>`).join('')}</ul></details>` : '')(op.filter(l => C.gaps(l).length))}
${S.dups.map(d => `<p class="note${d.hard ? ' e' : ''}"><b>${d.kind === 'code' ? 'Trùng khế ước' : d.hard ? 'Trùng xe' : 'Xe từng vay ở khế ước khác'}: ${esc(d.key)}.</b> Có ở ${d.loans.map(l => `${esc(l.code)} (${esc(bankName(l.bank))}, ${fmt(l.principal)} đ)`).join(', ')}.</p>`).join('')}
${sold.length ? `<p class="note">${sold.length} xe đã bán nhưng chưa trả nợ ngân hàng: ${sold.slice(0, 4).map(c => esc(c.vin)).join(', ')}${sold.length > 4 ? '…' : ''}. <a href="#xe" style="color:inherit">Xem xe</a></p>` : ''}
<div><h2 class="sub">Khoản vay mới thêm</h2><div class="pan"><table>${ev.map(e => `<tr><td><button class="l code" data-act="detail" data-id="${esc(e.l.id)}">${esc(e.l.code)}</button><small>${esc(bankName(e.l.bank))}, ${when(e.t)}</small></td><td class="r">${short(e.l.principal)}<small>hạn ${dueText(e.l)}</small></td></tr>`).join('') || '<tr><td>Chưa có.</td></tr>'}</table></div></div>`;
};

// Cách xếp khoản vay trong từng ngân hàng: [chiều, hàm so sánh]
const cmp = f => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : a.code < b.code ? -1 : 1; };
const SORT = { next: ['ascending', cmp(l => l.c.next?.safe || '9')], due: ['ascending', cmp(l => l.due)], bal: ['descending', cmp(l => -l.c.balance)], amt: ['descending', cmp(l => -l.principal)] };
const sortTh = (k, t, cls = '', tip = '') => `<th class="${cls}"${S.sort === k ? ` aria-sort="${SORT[k][0]}"` : ''}><button class="sort" id="so-${k}" data-act="sort" data-k="${k}" title="${tip}">${t}</button></th>`;
const loanRows = () => { const q = S.q.trim().toLowerCase(); return S.L.filter(l => (!S.fb || l.bank === S.fb) && !l.c.closed && (!q || [l.code, bankName(l.bank), l.note, ...C.liveCars(l).flatMap(c => [c.vin, c.model])].join(' ').toLowerCase().includes(q))).sort(SORT[S.sort][1]); };
// Dòng cộng: dùng cho từng ngân hàng và cho toàn bảng
const sumRow = (r, cls, head) => { const t = f => fmt(r.reduce((s, l) => s + f(l), 0)), n = r.reduce((s, l) => s + C.liveCars(l).length, 0), nx = r.map(l => l.c.next).filter(Boolean).sort((a, b) => a.safe < b.safe ? -1 : 1)[0], uk = r.some(l => !l.c.closed && !l.i.known);
  return `<tr class="${cls}"><td>${head}</td><td>${n ? `${n} xe` : ''}</td><td></td><td></td><td class="r"><b>${t(l => l.principal)}</b></td><td class="r"><b>${t(l => l.c.paid)}</b></td><td class="r hl"><b>${t(l => l.c.balance)}</b></td><td class="r"><b>${t(l => l.i.now)}</b><small>hết hạn ${t(l => l.i.end)}</small>${uk ? '<small class="wrn">gồm khoản chưa rõ đã trả</small>' : ''}</td><td>${nx ? inText(nx) : ''}</td><td class="r"><b>${t(feeSum)}</b></td><td></td></tr>`; };
const vLoans = () => {
  const r = loanRows(), gr = [...new Set([...S.banks.map(b => b.id), ...r.map(l => l.bank)])].map(id => [id, r.filter(l => l.bank === id)]).filter(x => x[1].length);
  return `<div class="bar"><h2>Khoản vay</h2><input id="q" type="search" placeholder="Số khế ước, số xe" aria-label="Tìm khoản vay" value="${esc(S.q)}"><select id="fb" aria-label="Lọc ngân hàng"><option value="">Mọi ngân hàng</option>${S.banks.map(b => `<option value="${esc(b.id)}"${S.fb === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select><button class="s" id="cols" data-act="cols" aria-pressed="${S.gon}" title="Ẩn hoặc hiện hai cột dư nợ trước vay, sau vay">${S.gon ? 'Đủ cột' : 'Gọn cột'}</button><button data-act="report">Xuất báo cáo Excel</button><button class="p" data-act="newloan">Thêm khoản vay</button></div>
<div class="pan sc"><table class="stack${S.gon ? ' compact' : ''}" id="tl"><thead><tr><th>Khế ước</th><th>Xe</th>${sortTh('due', 'Kỳ hạn, lãi suất', '', 'Xếp theo ngày đến hạn khế ước')}<th class="r">Dư nợ trước vay (đ)</th>${sortTh('amt', 'Đã giải ngân (đ)', 'r', 'Xếp theo số tiền giải ngân')}<th class="r">Gốc đã trả, ngày trả (đ)</th>${sortTh('bal', 'Gốc còn phải trả (đ)', 'r hl', 'Xếp theo gốc còn phải trả')}<th class="r">Lãi đến hôm nay (đ)</th>${sortTh('next', 'Kỳ phải trả tới', '', 'Xếp theo kỳ phải trả gần nhất')}<th class="r">Phí (đ)</th><th class="r">Dư nợ sau vay (đ)</th></tr></thead>${gr.map(([id, r]) => `<tbody>${sumRow(r, 'gh ' + bkc(id), `${bk(id)} <b>${r.length} khoản</b>`)}${r.map(l => `<tr class="ln ${bkc(l.bank)}"><td>${l.c.closed ? '' : `<span class="grp g${l.c.group}" title="${esc(l.c.why)}">Nhóm ${l.c.group}</span>`}<button class="l code" data-act="detail" data-id="${esc(l.id)}">${esc(l.code)}</button>${!l.c.closed && C.gaps(l).length ? '<small class="miss">Cần bổ sung</small>' : ''}</td><td>${carNo(l)}</td><td>${l.check?.due || l.check?.start ? 'Chưa rõ kỳ hạn' : C.term(l.start, l.due)}, ${rateText(l)}<small>${startText(l)}</small><small>đến ${vn(l.due)}</small>${l.check?.due ? '<small class="wrn">hạn tạm tính</small>' : ''}</td><td class="r">${fmt(l.a.before)}</td><td class="r"><b>${fmt(l.principal)}</b></td><td class="r">${l.c.paid ? `<b>${fmt(l.c.paid)}</b>${(p => `<span class="pg" role="img" aria-label="Đã trả ${dec(p, 1)}%" title="Đã trả ${dec(p, 1)}%"><i style="width:${p}%"></i></span>`)(Math.min(100, Math.floor(l.c.paid / l.principal * 1000) / 10))}${paidList(l)}` : '<span class="sm">Chưa trả</span>'}</td><td class="r hl"><b>${fmt(l.c.balance)}</b></td><td class="r">${intCell(l)}</td><td>${l.c.next ? `${inText(l.c.next)}<small>${l.c.next.kind === 'g' ? 'Gốc' : 'Lãi'} ${fmt(l.c.next.left)}</small><button class="s" data-act="pay" data-id="${esc(l.id)}" data-k="${esc(l.c.next.key)}" style="margin-top:6px;justify-self:start">Ghi trả</button>` : l.c.closed ? 'Đã tất toán' : 'Không còn'}</td><td class="r">${fmt(feeSum(l))}</td><td class="r">${fmt(l.a.after)}</td></tr>`).join('')}</tbody>`).join('') || '<tbody><tr><th colspan="11" style="border:0">Không có khoản vay nào khớp.</th></tr></tbody>'}${r.length ? `<tbody class="sum">${sumRow(r, '', `<b>Cộng ${r.length} khoản</b>`)}</tbody>` : ''}</table></div>`;
};

const carList = () => S.L.flatMap(l => C.liveCars(l).map(c => { const left = l.c.carLeft[c.id]; return { ...c, l, left, st: left === 0 ? 'paid' : c.sold ? 'sold' : 'in', part: left > 0 && left < c.amount }; }));
const CST = { in: 'Đang thế chấp', sold: 'Đã bán, chưa trả nợ', paid: 'Đã trả nợ' };
const vCars = () => {
  const inSt = carList().filter(c => !c.l.c.closed && (S.cs === 'all' || (S.cs === 'in' ? c.st !== 'paid' : c.st === S.cs))), mk = c => (c.model || '').trim().toLowerCase() || '-';
  const models = {}, codes = {}; // mỗi danh sách chỉ hiện lựa chọn còn xe theo bộ lọc kia
  for (const c of inSt) { if (!S.ck || c.l.id === S.ck) (models[mk(c)] ||= { t: c.model || 'Chưa rõ dòng xe', n: 0 }).n++; if (!S.cm || mk(c) === S.cm) (codes[c.l.id] ||= { t: `${c.l.code}, ${bankName(c.l.bank)}`, n: 0 }).n++; }
  if (S.cm && !models[S.cm]) models[S.cm] = { t: S.cm, n: 0 }; if (S.ck && !codes[S.ck]) codes[S.ck] = { t: S.L.find(l => l.id === S.ck)?.code || '', n: 0 };
  const opts = (o, v) => Object.entries(o).sort((a, b) => a[1].t.localeCompare(b[1].t, 'vi', { numeric: true })).map(([k, x]) => `<option value="${esc(k)}"${v === k ? ' selected' : ''}>${esc(x.t)} (${x.n} xe)</option>`).join('');
  const q = S.cq.trim().toLowerCase(), r = inSt.filter(c => (!S.cm || mk(c) === S.cm) && (!S.ck || c.l.id === S.ck) && (!q || [c.vin, c.model, c.l.code].join(' ').toLowerCase().includes(q))).sort((a, b) => a.l.due < b.l.due ? -1 : 1);
  const gm = new Map(), sum = x => x.reduce((t, c) => t + (c.amount || 0), 0), owe = x => x.reduce((t, c) => t + (c.left || 0), 0); for (const c of r) gm.has(c.l.id) ? gm.get(c.l.id).push(c) : gm.set(c.l.id, [c]); const gr = [...gm.values()];
  return `<div class="bar"><h2>Xe thế chấp</h2><input id="cq" type="search" placeholder="Số xe, dòng xe" aria-label="Tìm xe" value="${esc(S.cq)}"><select id="cm" aria-label="Lọc dòng xe"><option value="">Mọi dòng xe</option>${opts(models, S.cm)}</select><select id="ck" aria-label="Lọc khế ước"><option value="">Mọi khế ước</option>${opts(codes, S.ck)}</select><select id="cs" aria-label="Lọc tình trạng xe">${[['in', 'Chưa trả nợ'], ['sold', 'Đã bán, chưa trả nợ'], ['paid', 'Đã trả nợ'], ['all', 'Tất cả']].map(([k, t]) => `<option value="${k}"${S.cs === k ? ' selected' : ''}>${t}</option>`).join('')}</select>${S.cm || S.ck || S.cq ? '<button class="s" data-act="clearcars">Bỏ lọc</button>' : ''}</div>
<div class="strip"><span><b>${r.length}</b> xe trong danh sách</span><span>Còn nợ <b>${fmt(owe(r))} đ</b></span><span>Gốc đã trả được trừ theo xe từ trên xuống</span>${(n => n ? `<span class="miss">${n} xe chưa có số</span>` : '')(r.filter(c => !c.vin).length)}${(x => x.length ? `<span class="bad">${x.length} xe đã bán chưa trả nợ, ${fmt(owe(x))} đ</span>` : '')(r.filter(c => c.st === 'sold'))}${gr.length > 1 && !q ? `<button class="s" id="foldall" data-act="foldall" style="margin-left:auto">${gr.every(x => S.fold.has(x[0].l.id)) ? 'Mở tất cả' : 'Thu gọn tất cả'}</button>` : ''}</div>
<div class="pan"><table class="stack" id="tc"><thead><tr><th>Số xe</th><th>Dòng xe</th><th class="r">Tiền vay (đ)</th><th class="r">Còn nợ (đ)</th><th>Tình trạng</th><th></th></tr></thead>${gr.map(x => `<tbody class="${bkc(x[0].l.bank)}"><tr class="gh"><th colspan="2">${q ? '' : `<button class="fold" id="fo-${esc(x[0].l.id)}" data-act="fold" data-id="${esc(x[0].l.id)}" aria-expanded="${!S.fold.has(x[0].l.id)}">${S.fold.has(x[0].l.id) ? 'Mở' : 'Thu gọn'}</button>`}<button class="l code" data-act="detail" data-id="${esc(x[0].l.id)}">${esc(x[0].l.code)}</button> ${bk(x[0].l.bank)} ${mods(x)}</th><th class="r">Vay ${fmt(sum(x))}</th><th class="r">Còn ${fmt(owe(x))}</th><th>Đến hạn ${dueText(x[0].l)}</th><th class="r">${x[0].l.c.closed ? '' : `<button class="s" data-act="pay" data-id="${esc(x[0].l.id)}" data-k="${esc(x[0].l.c.next?.key || '')}">Ghi trả</button>`}</th></tr>${(!q && S.fold.has(x[0].l.id) ? [] : x).map(c => `<tr class="ln"><td>${c.vin ? `<b class="vin">${esc(c.vin)}</b>` : '<span class="miss">Chưa có số xe</span>'}</td><td>${mod(c.model)}</td><td class="r">${c.amount ? fmt(c.amount) : 'Chưa rõ'}${c.est ? '<small>chia đều từ tổng</small>' : ''}</td><td class="r"><b>${c.left == null ? 'Chưa rõ' : fmt(c.left)}</b></td><td class="${c.st === 'sold' ? 'bad' : ''}">${CST[c.st]}${c.part ? '<small>đã trả một phần</small>' : ''}${c.sold ? `<small>bán ${vn(c.sold)}</small>` : ''}</td><td class="r">${c.st === 'paid' ? '' : `<button class="s" id="sb-${esc(c.l.id)}-${esc(c.id)}" data-act="sold" data-id="${esc(c.l.id)}" data-c="${esc(c.id)}">${c.sold ? 'Bỏ đánh dấu bán' : S.askS === c.l.id + '/' + c.id ? 'Chắc chắn đã bán' : 'Đã bán'}</button>`}</td></tr>`).join('')}</tbody>`).join('') || '<tbody><tr><th colspan="6" style="border:0">Không có xe nào khớp.</th></tr></tbody>'}${r.length ? `<tbody class="sum"><tr><td><b>Cộng ${r.length} xe</b>${(n => n ? `<small class="bad">Số tiền chưa gồm ${n} xe chưa rõ tiền vay</small>` : '')(r.filter(c => !c.amount).length)}</td><td></td><td class="r"><b>${fmt(sum(r))}</b></td><td class="r"><b>${fmt(owe(r))}</b></td><td></td><td></td></tr></tbody>` : ''}</table></div>`;
};

// Thanh mức dùng: từ 80% vàng, từ 90% đỏ; luôn kèm số phần trăm
const gauge = (t, u, m) => { const p = u / m * 100; return `<div class="trk-g"><div class="trk-h"><span>${t}</span><b class="${p >= 90 ? 'bad' : p >= 80 ? 'wrn' : ''}">${dec(p, 1)}%</b></div><div class="trk" role="img" aria-label="${t}: ${dec(p, 1)}%"><i class="${p >= 90 ? 'o' : p >= 80 ? 'w' : ''}" style="width:${Math.min(100, p)}%"></i></div></div>`; };
const vBanks = () => `<div class="bar"><h2>Ngân hàng và hạn mức</h2><button class="p" data-act="newbank">Thêm ngân hàng</button></div><div class="banks">${S.banks.map(b => {
  const o = S.L.filter(l => l.bank === b.id && !l.c.closed), u = o.reduce((t, l) => t + l.c.balance, 0), g = bankGroup(b.id), x = b.expiry ? C.diff(S.now, b.expiry) : null;
  return `<div class="pan"><div class="bar" style="margin:0"><h2>${esc(b.name)}</h2>${o.length ? tag(g) : ''}</div><dl><dt>Dư nợ gốc</dt><dd><b>${fmt(u)} đ</b></dd>${b.limit ? `<dt>Hạn mức</dt><dd>${fmt(b.limit)} đ</dd><dt>Còn lại theo hạn mức</dt><dd class="${u > b.limit ? 'bad' : ''}">${u > b.limit ? 'Vượt ' + fmt(u - b.limit) : fmt(b.limit - u)} đ</dd>` : ''}<dt>${o.some(l => !l.i.known) ? 'Lãi từ ngày giải ngân đến hôm nay' : 'Lãi chưa trả đến hôm nay'}</dt><dd>${fmt(o.reduce((t, l) => t + l.i.now, 0))} đ</dd><dt>${o.some(l => !l.i.known) ? 'Lãi từ ngày giải ngân đến hết hạn' : 'Lãi chưa trả đến hết hạn'}</dt><dd>${fmt(o.reduce((t, l) => t + l.i.end, 0))} đ</dd>${o.some(l => !l.i.known) ? '<dt class="wrn">Chưa rõ ngân hàng đã thu lãi đến ngày nào</dt><dd></dd>' : ''}<dt>Khoản đang vay</dt><dd>${o.length}</dd>${b.asset ? `<dt>Tài sản bảo đảm định giá</dt><dd>${fmt(b.asset)} đ</dd><dt>Còn được giải ngân theo tài sản</dt><dd class="${u > b.asset ? 'bad' : ''}"><b>${u > b.asset ? 'Vượt ' + fmt(u - b.asset) : fmt(b.asset - u)} đ</b></dd>` : ''}${b.expiry ? `<dt>Hết hạn hạn mức</dt><dd class="${x <= 30 ? 'bad' : ''}">${vn(b.expiry)}${x < 0 ? ', đã hết' : x <= 60 ? `, còn ${x} ngày` : ''}</dd>` : ''}</dl>${b.limit ? gauge('Đã dùng hạn mức tín dụng', u, b.limit) : ''}${b.asset ? gauge('Dư nợ trên tài sản bảo đảm định giá', u, b.asset) : ''}${g > 1 ? `<p class="bad">Mọi khoản vay tại ngân hàng này bị xếp cùng nhóm ${g}.</p>` : ''}${b.note ? `<p>${esc(b.note)}</p>` : ''}<button class="s" data-act="editbank" data-id="${esc(b.id)}" style="margin-top:10px">Sửa</button></div>`;
}).join('') || '<div class="pan">Chưa có ngân hàng nào.</div>'}</div>
<details class="pan"><summary style="cursor:pointer;min-height:44px;padding-top:9px;font-weight:600">Cách app xếp nhóm nợ</summary><table class="stack"><thead><tr><th>Nhóm</th><th>Số ngày quá hạn</th><th>Tính từ khoản đến hạn ngày 01/03/2027</th></tr></thead><tbody>${[[1, 'Trong hạn hoặc quá hạn dưới 10 ngày', 'đến hết 10/03/2027'], [2, '10 đến 90 ngày', 'từ 11/03/2027'], [3, '91 đến 180 ngày', 'từ 31/05/2027'], [4, '181 đến 360 ngày', 'từ 29/08/2027'], [5, 'Trên 360 ngày', 'từ 25/02/2028']].map(([g, a, b]) => `<tr><td>${tag(g)}</td><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
<p>Căn cứ Điều 10 Thông tư 31/2024/TT-NHNN. Chậm gốc hoặc chậm lãi đều là quá hạn. Khách hàng có một khoản nhóm cao thì toàn bộ dư nợ tại ngân hàng đó theo nhóm cao nhất, và các ngân hàng khác điều chỉnh theo CIC. Sau khi trả đủ, ngân hàng còn theo dõi ít nhất 1 tháng (vay ngắn hạn) hoặc 3 tháng (vay trung, dài hạn) trước khi hạ nhóm. Đây là ước tính theo số ngày; kết quả chính thức do ngân hàng và CIC quyết định.</p></details>`;

const vLog = () => { const del = S.loans.filter(l => l.deleted), q = S.lq.trim().toLowerCase(), ev = events().filter(e => !q || [e.l.code, bankName(e.l.bank), e.a, e.u].join(' ').toLowerCase().includes(q)); return `<div class="bar"><h2>Nhật ký thay đổi</h2><input id="lq" type="search" placeholder="Khế ước, nội dung, người sửa" aria-label="Tìm trong nhật ký" value="${esc(S.lq)}"></div><div class="pan"><table id="log">${ev.slice(0, 300).map(e => `<tr><td style="white-space:nowrap">${when(e.t)}</td><td>${e.l.deleted ? `<b>${esc(e.l.code)}</b>` : `<button class="l code" data-act="detail" data-id="${esc(e.l.id)}">${esc(e.l.code)}</button>`}<small>${esc(bankName(e.l.bank))}</small></td><td>${esc(e.a)}${e.u ? `<small>Người sửa: ${esc(e.u)}</small>` : ''}</td></tr>`).join('') || `<tr><td>${q ? 'Không có dòng nào khớp.' : 'Chưa có thay đổi nào.'}</td></tr>`}</table></div>${ev.length > 300 ? `<p class="sm">Đang hiện 300 trong ${ev.length} dòng. Gõ vào ô tìm để lọc.</p>` : ''}${del.length ? `<h2 style="margin-bottom:10px">Khoản vay đã xóa</h2><div class="pan"><table>${del.map(l => `<tr><td><b>${esc(l.code)}</b><small>${esc(bankName(l.bank))}</small></td><td class="r">${fmt(l.principal)} đ</td><td class="r"><button class="s" data-act="undel" data-id="${esc(l.id)}">Khôi phục</button></td></tr>`).join('')}</table></div>` : ''}`; };

// Danh sách tài khoản, chỉ chủ kho xem được
const usersHtml = () => S.usersErr ? `<p>${esc(S.usersErr)}</p><div class="bar"><button data-act="users">Thử lại</button></div>` : !S.users ? '<p>Bấm để xem ai đã tạo tài khoản, khóa hoặc xóa.</p><div class="bar"><button data-act="users">Xem danh sách</button></div>' : !S.users.length ? '<p>Chưa có ai tạo tài khoản.</p><div class="bar"><button data-act="users">Tải lại</button></div>' : `<table class="stack"><thead><tr><th>Username</th><th>Ngày tạo</th><th>Xem gần nhất</th><th></th></tr></thead><tbody>${S.users.map(u => `<tr><td><b>${esc(u.username)}</b>${u.locked ? '<small class="bad">Đang khóa</small>' : ''}</td><td>${when(u.created)}</td><td>${u.seen ? when(u.seen) : ''}</td><td class="r"><button class="s" data-act="lock" data-id="${esc(u.id)}" data-on="${u.locked ? 0 : 1}">${u.locked ? 'Mở khóa' : 'Khóa'}</button> <button class="s" data-act="rmuser" data-id="${esc(u.id)}">${S.askU === u.id ? 'Bấm lần nữa để xóa' : 'Xóa'}</button></td></tr>`).join('')}</tbody></table><div class="bar" style="margin-top:10px"><button data-act="users">Tải lại</button></div>`;
const drawUsers = () => { const e = $('#users'); if (e) e.innerHTML = usersHtml(); };
const loadUsers = async () => { try { S.users = (await S.store.admin('/users')).users; S.usersErr = ''; } catch (e) { S.usersErr = errText(e); } drawUsers(); };

const vSet = () => `<div class="two"><div><h2 style="margin-bottom:10px">Đưa lịch trả nợ vào điện thoại</h2><div class="pan"><p>Tải tệp lịch rồi mở bằng Google Calendar, Lịch iPhone hoặc Outlook. Mỗi kỳ trả được nhắc lúc 8 giờ sáng trước 7 ngày, 3 ngày, 1 ngày và đúng ngày trả chậm nhất.</p><p><b>Tải lại tệp mỗi khi thêm khoản vay hoặc trả nợ,</b> vì lịch trong điện thoại không tự cập nhật. Nên tạo một lịch riêng tên Trả nợ để xóa lịch cũ trước khi nhập lại.</p><div class="bar"><button class="p" data-act="ics">Tải lịch nhắc hạn</button></div></div>
<h2 style="margin-bottom:10px">Sao lưu</h2><div class="pan"><p>Nên tải một bản mỗi tuần và cất trên máy công ty.</p><div class="bar"><button data-act="report">Xuất báo cáo Excel</button><button data-act="json">Tải toàn bộ dữ liệu</button></div></div></div>
<div><h2 style="margin-bottom:10px">Cài đặt tính toán</h2><form class="pan" id="sf" style="padding-block:14px"><label><span>Lãi phạt trên gốc quá hạn (% của lãi suất vay)</span><input id="s-pen" inputmode="numeric" value="${esc(S.set.penalty || 150)}"></label><p class="ec">Chỉ dùng để ước tính tiền phạt. Theo hợp đồng tín dụng, thường là 150.</p><label><span>Ngày ngân hàng nghỉ bù, nghỉ thêm</span><textarea id="s-hol" rows="4" placeholder="24/12/2027">${esc((S.set.holidays || []).map(vn).join('\n'))}</textarea></label><p class="ec">Mỗi dòng một ngày, dạng ngày/tháng/năm. Thứ Bảy, Chủ nhật, Tết và các ngày lễ đã có sẵn.</p><div id="s-er"></div><button class="p">Lưu cài đặt</button></form>${S.edit && !S.local ? `<h2 style="margin:26px 0 10px">Chia sẻ cho người khác xem</h2><div class="pan"><p><b>${esc(location.origin + location.pathname)}</b></p><div class="bar"><button class="p" data-act="share">Sao chép đường dẫn</button></div><p>Gửi đường dẫn này cho nhiều người được. Người nhận bấm Tạo tài khoản, nhập username và pass công ty. Ai biết pass công ty đều <b>xem và sửa được</b>, nên chỉ nói cho người tin cậy.</p></div><h2 style="margin:26px 0 10px">Tài khoản đã tạo</h2><div class="pan" id="users">${S.store.owner() ? usersHtml() : '<p>Chỉ chủ kho xem, khóa hoặc xóa được tài khoản.</p>'}</div>` : ''}</div></div>`;

// ---------- Nhắc nhở ----------
const REM = 'byd-nhac-ngay', NOTI = 'byd-thong-bao', mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { return ''; } };
const reminders = () => {
  const due = openObs(), op = S.L.filter(l => !l.c.closed), row = o => ({ l: o.l, t: `${o.kind === 'g' ? 'Trả gốc' : 'Trả lãi'} ${fmt(o.left)} đ`, s: `${wd(o.days ? o.due : o.safe)}`, w: inText(o) });
  const hot = due.filter(o => o.days || o.safeIn <= 7), soon = due.filter(o => o.kind === 'g' && !o.days && o.safeIn > 7 && o.safeIn <= 30);
  const fresh = events().filter(e => /^Thêm khoản vay/.test(e.a) && !e.l.deleted && e.l.principal && S.L.some(l => l.id === e.l.id && !l.c.closed) && Date.now() - new Date(e.t) < 3 * 864e5).map(e => ({ l: e.l, t: e.a, s: `Thêm lúc ${when(e.t)}`, w: '' }));
  const lim = S.banks.filter(b => b.expiry && C.diff(S.now, b.expiry) <= 30).map(b => ({ t: `Hạn mức ${b.name}`, s: vn(b.expiry), w: C.diff(S.now, b.expiry) < 0 ? '<span class="bad">Đã hết hạn</span>' : `<span class="wrn">Còn ${C.diff(S.now, b.expiry)} ngày</span>` }));
  const blind = op.filter(l => !l.i.known || l.check?.due).map(l => ({ l, t: [!l.i.known && 'Chưa có ngày trả lãi nên app không nhắc lãi được', l.check?.due && 'Ngày đáo hạn đang tạm tính'].filter(Boolean).join('. '), s: bankName(l.bank), w: '' }));
  return { hot: [...hot.map(row), ...lim], g: [['Quá hạn và phải trả trong 7 ngày', [...hot.map(row)]], ['Gốc đến hạn trong 30 ngày', soon.map(row)], ['Hạn mức ngân hàng sắp hết', lim], ['App chưa nhắc đủ vì thiếu thông tin', blind], ['Khoản vay mới thêm', fresh]].filter(x => x[1].length), late: due.some(o => o.days), n: hot.length + soon.length + lim.length };
};
const canNoti = () => 'Notification' in window && 'serviceWorker' in navigator;
const dRemind = () => { const R = reminders(), on = canNoti() && Notification.permission === 'granted' && mem(NOTI) === '1';
  return shell('Nhắc nhở', `${R.g.map(([h, x]) => `<h3>${h}</h3><table class="rem"><tbody>${x.map(o => `<tr class="ln ${o.l ? bkc(o.l.bank) : 'b0'}"><td>${o.l ? `<button class="l code" data-act="detail" data-id="${esc(o.l.id)}">${esc(o.l.code)}</button>` : ''}<b>${esc(o.t)}</b><small>${esc(o.s)}</small></td><td class="r">${o.w}</td></tr>`).join('')}</tbody></table>`).join('') || '<p>Không có việc nào cần nhắc.</p>'}
<h3>Thông báo trên máy này</h3>${!canNoti() ? '<p>Trình duyệt này không hiện được thông báo. Dùng lịch nhắc hạn trong mục Nhắc hạn, sao lưu.</p>' : `<p>${on ? 'Đang bật. Mỗi ngày nhắc một lần khi trang đang mở.' : Notification.permission === 'denied' ? 'Trình duyệt đang chặn thông báo của trang này. Mở lại trong cài đặt trang của trình duyệt.' : 'Hiện thông báo mỗi ngày một lần khi có kỳ phải trả trong 7 ngày. Thông báo không ghi số tiền hay khế ước.'} Khi trang đã đóng thì không nhắc được, nên vẫn cần tải lịch nhắc hạn vào điện thoại.</p>`}`, `<button data-act="ics">Tải lịch nhắc hạn</button>${canNoti() && Notification.permission !== 'denied' ? `<button class="p" data-act="noti">${on ? 'Tắt thông báo' : 'Bật thông báo'}</button>` : ''}`); };
const notify = async (t, tag) => { try { if (!canNoti() || Notification.permission !== 'granted' || mem(NOTI) !== '1') return false; const r = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; await r.showNotification('BYD SÔNG LAM', { body: t, tag, lang: 'vi' }); return true; } catch { return false; } };
// Mỗi ngày một lần trên mỗi máy: mở bảng nhắc và hiện thông báo nếu có việc gấp
const daily = () => {
  if (!ready() || S.f || document.hidden && mem(NOTI) !== '1') return; const R = reminders(); if (!R.hot.length) return;
  const txt = `${R.late ? 'Có khoản đã quá hạn. ' : ''}${R.hot.length} việc cần xử lý trong 7 ngày tới. Mở trang để xem.`;
  if (mem(NOTI) === '1' && mem(NOTI + '-ngay') !== S.now) { mem(NOTI + '-ngay', S.now); notify(txt, 'han'); }
  if (!document.hidden && mem(REM) !== S.now) { mem(REM, S.now); open({ type: 'remind' }); }
};

// ---------- Hộp thoại ----------
const open = f => { S.f = f; dlg.classList.remove('out'); drawDlg(); if (!dlg.open) dlg.showModal(); };
const close = () => { S.f = null; if (calm) return dlg.close(); dlg.classList.add('out'); setTimeout(() => { dlg.classList.remove('out'); if (!S.f) dlg.close(); }, 170); };
dlg.addEventListener('cancel', e => { e.preventDefault(); if (!S.f || ['detail', 'remind'].includes(S.f.type) || !S.f.dirty) close(); else toast('Còn dữ liệu chưa lưu.', 'Bỏ thay đổi', close); });
const shell = (t, body, foot) => `<div class="dh"><h2>${t}</h2><button class="s" data-act="x">Đóng</button></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ''}`;
const drawDlg = () => { const y = dlg.scrollTop; dlg.innerHTML = { loan: dLoan, pay: dPay, bank: dBank, detail: dDetail, login: dLogin, remind: dRemind }[S.f.type](); if (!TO.hidden) dlg.append(TO); refresh(); dlg.scrollTop = y; };
const F = (id, lab, html, cls = '') => `<label class="${cls}"><span>${lab}</span>${html}<small class="ec" data-e="${id}"></small></label>`;
const inp = (k, o = '') => `<input id="f-${k}" data-f="${k}" value="${esc(S.f.v[k] ?? '')}" ${o}>`;
const mon = k => `<input id="f-${k}" data-f="${k}" data-m inputmode="numeric" autocomplete="off" value="${S.f.v[k] ? fmt(S.f.v[k]) : ''}">`;
const sel = (k, o) => `<select id="f-${k}" data-f="${k}">${o.map(([a, b]) => `<option value="${esc(a)}"${String(S.f.v[k] ?? '') === String(a) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
const days = (k, o = '') => `<input id="f-${k}" data-f="${k}" type="date" value="${esc(S.f.v[k] ?? '')}" ${o}>`;
const saveBtn = t => `<button data-act="x">Hủy</button><button class="p" data-act="save" id="sv">${t}</button>`;

// Khoản vay
const newLoan = () => { const b = S.banks[0] || {}; return { code: '', bank: S.banks.length === 1 ? b.id : '', type: 'xe', start: S.now, due: '', principal: 0, rate: '', basis: 365, intMode: 'monthly', intDay: S.banks.length === 1 ? b.intDay || 25 : 25, mode: 'bullet', schedule: [], rates: [], cars: [{ id: uid(), vin: '', model: '', color: '', amount: 0 }], fees: [], rs: '', bankGroup: '', note: '', past: '', intFrom: '', check: {} }; };
const toV = l => ({ ...newLoan(), ...structuredClone({ code: l.code, bank: l.bank, type: l.type, start: l.start, due: l.due, principal: l.principal, basis: l.basis, intMode: l.intMode, intDay: l.intDay, mode: l.mode, schedule: l.schedule || [], rs: l.rs || '', bankGroup: l.bankGroup || '', note: l.note || '', intFrom: l.intFrom || '', check: l.check || {} }), rate: dec(l.rate, 4), rates: (l.rates || []).map(r => ({ from: r.from, rate: dec(r.rate, 4) })), cars: C.liveCars(l).map(({ est, ...c }) => est ? { ...c, amount: 0 } : c), fees: C.liveFees(l) });
const buildLoan = () => {
  const v = S.f.v, cars = {}; v.cars.forEach((c, i) => cars[c.id] = { vin: (c.vin || '').trim().toUpperCase(), model: (c.model || '').trim(), color: (c.color || '').trim(), amount: c.amount || 0, sold: c.sold || '', removed: false, n: i });
  const old = S.f.id && S.loans.find(l => l.id === S.f.id);
  if (old) for (const id in old.cars || {}) if (!cars[id]) cars[id] = { ...old.cars[id], removed: true };
  const fees = {}; v.fees.forEach(x => fees[x.id] = { type: x.type, date: x.date, amount: x.amount || 0, note: (x.note || '').trim(), removed: false });
  if (old) for (const id in old.fees || {}) if (!fees[id]) fees[id] = { ...old.fees[id], removed: true };
  return { code: v.code.trim(), bank: v.bank, type: v.type, start: v.start, due: v.due, principal: v.principal || 0, rate: pct(v.rate), basis: +v.basis, intMode: v.intMode, intDay: +v.intDay, mode: v.mode, schedule: v.mode === 'schedule' ? v.schedule.map(s => ({ date: s.date, amount: s.amount || 0 })).sort((a, b) => a.date < b.date ? -1 : 1) : [], rates: v.rates.map(r => ({ from: r.from, rate: pct(r.rate) })), cars, fees, rs: v.rs, bankGroup: +v.bankGroup || 0, note: v.note.trim(), intFrom: v.intFrom || '', check: { ...v.check } };
};
const dLoan = () => { const v = S.f.v, e = S.f.id; return shell(e ? 'Sửa khoản vay' : 'Thêm khoản vay', `<div class="g">
${F('code', 'Số khế ước nhận nợ', inp('code', 'autocomplete="off"'))}${F('bank', 'Ngân hàng', sel('bank', [['', 'Chọn ngân hàng'], ...S.banks.map(b => [b.id, b.name])]))}
${F('type', 'Loại vay', sel('type', Object.entries(TYPE)))}${F('principal', 'Số tiền giải ngân (đ)', mon('principal'))}
${F('start', 'Ngày giải ngân', days('start'))}<div><label><span>Ngày đến hạn</span>${days('due')}</label><small class="ec" data-e="due"></small><div class="bar" style="margin:4px 0 0;gap:6px">${[3, 4, 6, 12].map(n => `<button type="button" class="s" data-act="term" data-n="${n}">${n} tháng</button>`).join('')}</div></div>
${F('rate', 'Lãi suất (%/năm)', inp('rate', 'inputmode="decimal" autocomplete="off" placeholder="7,5"'))}${F('basis', 'Cơ sở tính lãi', sel('basis', [[365, '365 ngày/năm'], [360, '360 ngày/năm']]))}
${F('intMode', 'Trả lãi', sel('intMode', [['monthly', 'Hằng tháng'], ['quarterly', 'Ba tháng một lần'], ['end', 'Một lần khi đến hạn'], ['none', 'Chưa rõ, chưa nhắc lãi']]))}${v.intMode === 'end' || v.intMode === 'none' ? '<div></div>' : F('intDay', 'Ngày trả lãi trong tháng', inp('intDay', 'inputmode="numeric"'))}
${F('mode', 'Trả gốc', sel('mode', [['bullet', 'Một lần khi đến hạn'], ['schedule', 'Nhiều kỳ theo lịch']]))}${F('intFrom', 'Lãi đã trả đến ngày (bỏ trống nếu chưa trả kỳ nào)', days('intFrom'))}</div>
${Object.values(v.check).some(Boolean) ? `<div class="note"><b>Thông tin chưa chắc chắn. Đánh dấu khi đã đối chiếu với ngân hàng.</b>${Object.entries(v.check).filter(([, t]) => t).map(([k, t]) => `<label class="ck"><input type="checkbox" id="f-q${k}" data-q="${k}"><span>${esc(t)}</span></label>`).join('')}</div>` : ''}
${v.mode === 'schedule' ? `<h3>Lịch trả gốc</h3>${v.schedule.map((s, i) => `<div class="row d"><label><span>Ngày trả</span><input type="date" id="f-s${i}d" data-a="schedule" data-i="${i}" data-f="date" value="${esc(s.date)}"></label><label><span>Số tiền gốc (đ)</span><input id="f-s${i}a" data-a="schedule" data-i="${i}" data-f="amount" data-m inputmode="numeric" value="${s.amount ? fmt(s.amount) : ''}"></label><button class="s" data-act="rm" data-a="schedule" data-i="${i}">Bỏ</button></div>`).join('')}<div class="bar" style="margin-top:8px"><button class="s" data-act="add" data-a="schedule">Thêm kỳ</button><button class="s" data-act="even">Chia đều hằng tháng đến hạn</button></div>` : ''}
<h3>Xe giải ngân trong khế ước</h3>${v.cars.map((c, i) => `<div class="row x">${[['vin', 'Số xe (số khung)'], ['model', 'Dòng xe']].map(([k, t]) => `<label><span>${t}</span><input id="f-c${i}${k}" data-a="cars" data-i="${i}" data-f="${k}" value="${esc(c[k])}" autocomplete="off"></label>`).join('')}<label><span>Tiền vay (đ)</span><input id="f-c${i}amt" data-a="cars" data-i="${i}" data-f="amount" data-m inputmode="numeric" value="${c.amount ? fmt(c.amount) : ''}"></label><button class="s" data-act="rm" data-a="cars" data-i="${i}">Bỏ</button></div>`).join('')}<div class="bar" style="margin-top:8px"><button class="s" data-act="add" data-a="cars">Thêm xe</button>${v.cars.length ? '<button class="s" data-act="sumcars">Lấy tổng tiền xe làm số giải ngân</button>' : ''}</div>
<h3>Phí phát sinh, phí UPAS</h3>${v.fees.map((x, i) => `<div class="row c"><label><span>Loại phí</span><select id="f-p${i}t" data-a="fees" data-i="${i}" data-f="type">${Object.entries(FEE).map(([k, t]) => `<option value="${k}"${x.type === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label><span>Ngày thu</span><input type="date" id="f-p${i}d" data-a="fees" data-i="${i}" data-f="date" value="${esc(x.date)}"></label><label><span>Ghi chú</span><input id="f-p${i}n" data-a="fees" data-i="${i}" data-f="note" value="${esc(x.note)}"></label><label><span>Số tiền (đ)</span><input id="f-p${i}a" data-a="fees" data-i="${i}" data-f="amount" data-m inputmode="numeric" value="${x.amount ? fmt(x.amount) : ''}"></label><button class="s" data-act="rm" data-a="fees" data-i="${i}">Bỏ</button></div>`).join('')}<div class="bar" style="margin-top:8px"><button class="s" data-act="add" data-a="fees">Thêm phí</button></div>
<details${v.rates.length || v.rs || v.bankGroup || v.note ? ' open' : ''}><summary style="cursor:pointer;min-height:44px;padding-top:10px;font-weight:600">Lãi suất thả nổi, cơ cấu nợ, ghi chú</summary>
${v.rates.map((r, i) => `<div class="row d"><label><span>Áp dụng từ ngày</span><input type="date" id="f-r${i}d" data-a="rates" data-i="${i}" data-f="from" value="${esc(r.from)}"></label><label><span>Lãi suất mới (%/năm)</span><input id="f-r${i}r" data-a="rates" data-i="${i}" data-f="rate" inputmode="decimal" value="${esc(r.rate)}"></label><button class="s" data-act="rm" data-a="rates" data-i="${i}">Bỏ</button></div>`).join('')}<div class="bar" style="margin:8px 0 14px"><button class="s" data-act="add" data-a="rates">Thêm lần đổi lãi suất</button></div>
<div class="g">${F('rs', 'Nợ đã cơ cấu lại', sel('rs', Object.entries(RS).sort((a, b) => a[0] === '' ? -1 : b[0] === '' ? 1 : 'AB23'.indexOf(a[0]) - 'AB23'.indexOf(b[0]))))}${F('bankGroup', 'Nhóm nợ ngân hàng hoặc CIC đã báo', sel('bankGroup', [['', 'Chưa có thông báo'], ...[1, 2, 3, 4, 5].map(n => [n, 'Nhóm ' + n])]))}<label class="w"><span>Ghi chú</span><textarea id="f-note" data-f="note" rows="2">${esc(v.note)}</textarea></label></div></details>
<div id="past"></div><div id="pv"></div><div id="er" role="alert"></div>`, saveBtn(e ? 'Lưu thay đổi' : 'Lưu khoản vay')); };

const pastPays = L => { // các kỳ đến hạn trước hôm nay, ghi trả đúng hạn
  const out = {}; let loan = { ...L, payments: {} }, i = 0;
  for (const it of C.installments(L)) if (it.date < S.now) out['p0g' + i++] = { date: it.date, principal: it.amount, interest: {}, penalty: 0, cars: [], note: 'Số liệu đầu kỳ', at: '0' };
  loan.payments = { ...out };
  for (const o of C.calc(loan, S.now, S.opt).obs) if (o.kind === 'l' && o.due < S.now) out['p0l' + i++] = { date: o.due, principal: 0, interest: { [o.start]: { amt: o.amount, full: true } }, penalty: 0, cars: [], note: 'Số liệu đầu kỳ', at: '0' };
  return out;
};
const loanIssues = () => {
  const L = buildLoan(), old = S.f.id && S.L.find(l => l.id === S.f.id), er = C.checkLoan(L, S.loans.filter(l => !l.deleted), S.f.id), wa = [];
  // Khoản nhập từ file còn thiếu số xe: cho lưu phần đã có, kèm cảnh báo
  if (old && C.liveCars(old).some(c => !c.vin) || old && !C.liveCars(old).length) for (const t of [...er]) if (/chưa nhập số xe|ít nhất một số xe|chưa có số tiền vay|^Tổng tiền vay các xe/.test(t)) { er.splice(er.indexOf(t), 1); wa.push(t); }
  let c = null, past = 0;
  if (!er.length) {
    const full = { ...L, payments: old?.payments || {} }; c = C.calc(full, S.now, S.opt);
    if (old) {
      if (c.balance < 0) er.push(`Số tiền giải ngân nhỏ hơn số gốc đã trả ${fmt(c.paid)} đ.`);
      if (c.orphans.length) er.push('Thay đổi này làm lệch các kỳ lãi đã ghi trả. Hủy phiếu trả lãi liên quan trước, rồi sửa lại.');
      for (const id of old.c.paidCars) if (L.cars[id]?.removed) er.push(`Xe ${L.cars[id].vin} đã ghi trả nợ, không bỏ được.`);
    } else { past = c.obs.filter(o => o.due < S.now).length; if (past && !S.f.v.past) er.push('Chọn tình trạng các kỳ đã đến hạn trước hôm nay.'); if (past && S.f.v.past === 'ok') c = C.calc({ ...L, payments: pastPays(L) }, S.now, S.opt); }
    const b = S.banks.find(x => x.id === L.bank), u = S.L.filter(l => l.bank === L.bank && l.id !== S.f.id).reduce((t, l) => t + l.c.balance, 0);
    if (b?.limit && u + c.balance > b.limit) wa.push(`Vượt hạn mức ${b.name} ${fmt(u + c.balance - b.limit)} đ.`);
    if (b?.asset && u + c.balance > b.asset) wa.push(`Vượt giá trị tài sản bảo đảm tại ${b.name} ${fmt(u + c.balance - b.asset)} đ.`);
    if (b?.expiry && L.start > b.expiry) wa.push(`Hạn mức ${b.name} đã hết hạn từ ${vn(b.expiry)}.`);
    if (L.start > S.now) wa.push('Ngày giải ngân nằm trong tương lai.');
    if (L.rate < 2 || L.rate > 18) wa.push(`Lãi suất ${dec(L.rate, 4)}%/năm khác thường.`);
    if (L.type !== 'tdh' && !c.short) wa.push('Thời hạn trên 12 tháng nhưng loại vay là ngắn hạn.');
    if (L.principal < 1e6) wa.push(`Số tiền giải ngân chỉ ${fmt(L.principal)} đ.`);
    for (const x of C.liveCars(L)) if (x.vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(x.vin)) wa.push(`Số xe ${x.vin} không đủ 17 ký tự chuẩn (không có chữ I, O, Q).`);
  }
  for (const d of er.length ? [] : C.dups([...S.L.filter(l => l.id !== S.f.id), { ...L, id: '_', payments: old?.payments || {} }])) if (!d.hard && d.loans.some(l => l.id === '_')) wa.push(`Xe ${d.key} từng vay ở khế ước ${d.loans.filter(l => l.id !== '_').map(l => l.code).join(', ')} và đã trả nợ.`);
  const a = er.length ? null : C.around({ ...L, id: S.f.id || '_', created: old?.created || '~' }, S.L);
  return { L, er, wa, c, past, a };
};

// Trả nợ
const payLoan = () => S.L.find(l => l.id === S.f.v.loan);
const openPay = (id, key) => {
  const l = S.L.find(x => x.id === id); if (!l) return;
  const v = { loan: id, date: S.now, principal: 0, int: {}, penalty: 0, note: '' }, o = l.c.open.find(x => x.key === key);
  if (o?.kind === 'g') v.principal = o.left;
  if (o?.kind === 'l') v.int[o.start] = { on: true };
  open({ type: 'pay', pid: uid(), v });
};
const periods = () => { // kỳ lãi còn nợ, tính lại theo số gốc đang nhập
  const l = payLoan(), v = S.f.v, ok = C.validDate(v.date) && v.date <= S.now;
  const c = C.calc({ ...l, payments: { ...l.payments, _d: { date: ok ? v.date : S.now, principal: Math.min(v.principal || 0, l.c.balance), at: '~' } } }, S.now, S.opt), end = c.balance <= 0;
  const r = c.open.filter(o => o.kind === 'l' && (end || o.inDays <= 45 || v.int[o.start]?.on));
  for (const k in v.int) if (!r.some(o => o.start === k)) delete v.int[k];
  for (const o of r) { const x = v.int[o.start] ||= { on: false }; if (end && !x.tick) x.on = true; if (!x.touched) x.amt = o.left; if (x.full === undefined) x.full = true; }
  return { r, end, c };
};
const intRows = () => { const { r } = periods(), v = S.f.v; return r.map(o => { const x = v.int[o.start]; return `<div class="row i"><label class="ck"><input type="checkbox" id="f-i${o.start}" data-int="${o.start}" data-k="on"${x.on ? ' checked' : ''}><span>Lãi ${vn(o.start)} – ${vn(o.due)}<small class="sm">app tính ${fmt(o.left)} đ${o.days ? `, quá hạn ${o.days} ngày` : ''}</small></span></label><label><span>Ngân hàng thu (đ)</span><input id="f-a${o.start}" data-int="${o.start}" data-k="amt" data-m inputmode="numeric" value="${x.amt ? fmt(x.amt) : ''}"${x.on ? '' : ' disabled'}></label><label class="ck"><input type="checkbox" id="f-u${o.start}" data-int="${o.start}" data-k="full"${x.full ? ' checked' : ''}${x.on ? '' : ' disabled'}><span>Đã đủ kỳ này</span></label></div>`; }).join('') || '<p class="sm">Không có kỳ lãi nào chưa trả.</p>'; };
const dPay = () => { const l = payLoan(); return shell(`Ghi trả nợ, ${esc(l.code)}`, `<p style="margin-top:0">${esc(bankName(l.bank))}. Dư nợ gốc <b>${fmt(l.c.balance)} đ</b>. Chỉ ghi khi ngân hàng đã thu tiền, theo số trên giấy báo nợ.</p>
<div class="g">${F('date', 'Ngày ngân hàng thu', days('date', `max="${S.now}"`))}<div><label><span>Gốc đã trả (đ)</span>${mon('principal')}</label><small class="ec" data-e="principal"></small>${l.c.balance > 0 ? '<button type="button" class="s" data-act="allp">Trả hết gốc</button>' : ''}</div></div>
<h3>Lãi đã trả</h3><div id="ints">${intRows()}</div><div class="g" style="margin-top:16px">${F('penalty', 'Phạt, phí (đ, nếu có)', mon('penalty'))}${F('note', 'Số chứng từ, ghi chú', inp('note'))}</div><div id="pv"></div><div id="er" role="alert"></div>`, saveBtn('Ghi nhận đã trả')); };
const buildPay = () => { const v = S.f.v, interest = {}; for (const k in v.int) if (v.int[k].on) interest[k] = { amt: v.int[k].amt || 0, full: !!v.int[k].full }; return { date: v.date, principal: v.principal || 0, interest, penalty: v.penalty || 0, cars: [], note: v.note.trim(), at: new Date().toISOString() }; };
const payIssues = () => {
  const l = payLoan(), p = buildPay(), er = C.checkPay(l, p, S.now), wa = []; let c = null;
  for (const k in p.interest) if (!p.interest[k].amt) er.push(`Chưa nhập số tiền lãi kỳ từ ${vn(k)}.`);
  if (l.payments?.[S.f.pid]) er.push('Phiếu này đã được ghi.');
  if (!er.length) {
    c = C.calc({ ...l, payments: { ...l.payments, _d: p } }, S.now, S.opt);
    for (const o of periods().r) { const x = p.interest[o.start]; if (x?.full && Math.abs(x.amt - o.left) > Math.max(1000, o.left * .01)) wa.push(`Lãi kỳ từ ${vn(o.start)} lệch ${fmt(Math.abs(x.amt - o.left))} đ so với app tính. Đối chiếu giấy báo và lãi suất.`); }
    if (C.diff(p.date, S.now) > 7) wa.push(`Ngày thu lùi ${C.diff(p.date, S.now)} ngày so với hôm nay.`);
    if (l.c.penalty > 0 && p.principal && !p.penalty) wa.push(`Gốc trả trễ hạn, tiền phạt ước khoảng ${fmt(l.c.penalty)} đ nhưng chưa ghi phạt.`);
  }
  return { p, er, wa, c, l };
};

// Ngân hàng
const dBank = () => shell(S.f.id ? 'Sửa ngân hàng' : 'Thêm ngân hàng', `<div class="g">${F('name', 'Tên ngân hàng, chi nhánh', inp('name', 'placeholder="BIDV Nghệ An"'))}${F('limit', 'Hạn mức tín dụng (đ, bỏ trống nếu không có)', mon('limit'))}${F('asset', 'Tài sản bảo đảm định giá (đ, nếu có)', mon('asset'))}${F('expiry', 'Ngày hết hạn hạn mức', days('expiry'))}${F('intDay', 'Ngày trả lãi hằng tháng', inp('intDay', 'inputmode="numeric"'))}<label class="w"><span>Ghi chú, cán bộ phụ trách</span><textarea id="f-note" data-f="note" rows="2">${esc(S.f.v.note)}</textarea></label></div><div id="er" role="alert"></div>`, (S.f.id && !S.loans.some(l => l.bank === S.f.id) ? '<button data-act="delbank" style="margin-right:auto">Xóa</button>' : '') + saveBtn('Lưu ngân hàng'));
const bankIssues = () => { const v = S.f.v, er = [], d = +v.intDay; if (!v.name.trim()) er.push('Chưa nhập tên ngân hàng.'); if (S.banks.some(b => b.id !== S.f.id && b.name.trim().toLowerCase() === v.name.trim().toLowerCase())) er.push('Ngân hàng này đã có.'); if (!(Number.isInteger(d) && d >= 1 && d <= 31)) er.push('Ngày trả lãi phải từ 1 đến 31.'); if (v.expiry && !C.validDate(v.expiry)) er.push('Ngày hết hạn không hợp lệ.'); return { er, wa: [] }; };

// Đăng nhập
const tokUrl = (name, perm) => `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(name)}&contents=${perm}&expires_in=365`;
const KEEP = '<label class="ck"><input type="checkbox" id="f-keep" checked><span>Nhớ máy này, lần sau chỉ cần username. Bỏ chọn nếu là máy dùng chung.</span></label>';
const dLogin = () => { const m = S.f.mode || 'in';
  if (m === 'up') return shell('Tạo tài khoản', `<label style="margin-top:0"><span>Username</span><input id="f-user" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="vd. nguyenvana"></label><label><span>Pass công ty</span><input id="f-code" type="password" inputmode="numeric" autocomplete="off"></label>${KEEP}<div id="er" role="alert"></div><p class="sm">Username sẽ ghi vào nhật ký mỗi khi bạn sửa. Đã có tài khoản thì <a href="#" data-act="login">đăng nhập</a>.</p>`, '<button data-act="x">Hủy</button><button class="p" data-act="dosignup" id="sv">Tạo tài khoản</button>');
  if (m === 'gh') return shell('Chủ kho đăng nhập', `<p style="margin-top:0">Dán mã GitHub có quyền sửa. Không đưa mã này cho ai.</p><label><span>Mã truy cập</span><input id="f-tok" type="password" autocomplete="current-password" placeholder="github_pat_…"></label>${KEEP.replace(' checked', '').replace(/<span>.*<\/span>/, '<span>Nhớ trên máy này. Chỉ chọn nếu là máy riêng của bạn.</span>')}<div id="er" role="alert"></div><details><summary style="cursor:pointer;min-height:44px;padding-top:10px;font-weight:600">Chưa có mã sửa</summary>${tokSteps('Sua khoan vay', 'write')}</details><p class="sm"><a href="#" data-act="login">Đăng nhập bằng username</a></p>`, '<button data-act="x">Hủy</button><button class="p" data-act="dologin" id="sv">Đăng nhập</button>');
  const kn = S.store.known(), np = S.f.np; return shell('Đăng nhập', `<label style="margin-top:0"><span>Username</span><input id="f-user" list="kn" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="vd. nguyenvana" value="${esc(S.f.u ?? (kn.length === 1 ? kn[0] : ''))}"><datalist id="kn">${kn.map(u => `<option value="${esc(u)}">`).join('')}</datalist></label>${np ? `<p class="note">Username này chưa đăng nhập trên máy này. Nhập pass công ty một lần.</p><label><span>Pass công ty</span><input id="f-code" type="password" inputmode="numeric" autocomplete="off"></label>${KEEP}` : ''}<div id="er" role="alert"></div><p class="sm">Chưa có tài khoản thì <a href="#" data-act="signup">tạo tài khoản</a>.</p><p class="sm"><a href="#" data-act="ghlogin">Tôi là chủ kho, đăng nhập bằng mã GitHub</a></p>`, '<button data-act="x">Hủy</button><button class="p" data-act="dosignin" id="sv">Đăng nhập</button>'); };
const tokSteps = (name, perm) => { const r = S.store.repo; return r ? `<ol><li>Mở <a href="${esc(tokUrl(name, perm))}" target="_blank" rel="noopener">trang tạo mã của GitHub</a> bằng tài khoản ${esc(r.owner)}.</li><li>Mục Repository access chọn Only select repositories, rồi chỉ chọn <b>${esc(r.repo)}</b>.</li><li>Mục Permissions kiểm tra Contents là <b>${perm === 'write' ? 'Read and write' : 'Read-only'}</b>.</li><li>Bấm Generate token rồi sao chép mã.</li></ol>` : ''; };

// Chi tiết
const dDetail = () => { const l = S.L.find(x => x.id === S.f.id); if (!l) return shell('Khoản vay', '<p>Khoản vay đã bị xóa.</p>'); const c = l.c, pays = Object.entries(l.payments || {}).sort((a, b) => a[1].date < b[1].date ? 1 : -1), cars = carList().filter(x => x.l.id === l.id), fees = C.liveFees(l);
  const T = [['tt', 'Thông tin'], ['ky', `Các kỳ trả (${c.obs.length})`], ['xe', `Xe (${cars.length})`], ['pt', `Phiếu trả, phí (${pays.length + fees.length})`]], t = S.f.tab || 'tt', on = (k, h) => t === k ? h : '';
  return shell(`${esc(l.code)} ${bk(l.bank)} ${tag(c.group)}`, `${!c.closed && C.gaps(l).length ? `<div class="note"><b>Cần bổ sung</b><ul>${C.gaps(l).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}${c.days ? `<p class="note e"><b>Quá hạn ${c.days} ngày, ${fmt(c.overdue)} đ.</b> ${c.jump ? `Chưa trả thì lên nhóm ${c.jump.group} vào ${wd(c.jump.date)}.` : ''}${c.penalty ? ` Phạt trên gốc ước đến hôm nay ${fmt(c.penalty)} đ.` : ''}</p>` : ''}<div class="tabs" role="tablist">${T.map(([k, h]) => `<button role="tab" id="tab-${k}" aria-selected="${t === k}" data-act="tab" data-t="${k}">${h}</button>`).join('')}</div>${on('tt', `<div class="g" style="gap:0 34px"><dl><dt>Ngân hàng</dt><dd>${esc(bankName(l.bank))}</dd><dt>Loại vay</dt><dd>${TYPE[l.type] || ''}</dd><dt>Dư nợ trước vay</dt><dd>${fmt(l.a.before)} đ</dd><dt>Đã giải ngân</dt><dd>${fmt(l.principal)} đ</dd><dt>Dư nợ sau vay</dt><dd>${fmt(l.a.after)} đ</dd><dt>Gốc còn nợ</dt><dd><b>${fmt(c.balance)} đ</b></dd>${c.closed || l.check?.rate ? '' : `<dt>${l.i.known ? 'Lãi chưa trả đến hôm nay' : 'Lãi đến hôm nay, chưa rõ đã trả'}</dt><dd>${fmt(l.i.now)} đ</dd><dt>Lãi đến hết hạn</dt><dd>${fmt(l.i.end)} đ</dd>`}<dt>Lãi đã ghi trả</dt><dd>${fmt(l.i.paid)} đ</dd><dt>Lãi suất</dt><dd>${l.check?.rate ? 'Chưa rõ' : `${dec(C.rateAt(l, S.now), 4)}%/năm, ${l.basis} ngày`}</dd></dl><dl><dt>Ngày giải ngân</dt><dd>${startText(l)}</dd><dt>Kỳ hạn</dt><dd>${l.check?.due || l.check?.start ? 'Chưa rõ' : C.term(l.start, l.due)}</dd><dt>Đến hạn</dt><dd>${dueText(l)}</dd><dt>Nhóm nợ</dt><dd>${tag(c.group)}</dd><dt>Căn cứ</dt><dd>${esc(c.why)}</dd><dt>Trễ nhất từng có</dt><dd>${c.maxLate ? c.maxLate + ' ngày' : 'Chưa trễ'}</dd></dl></div>${l.note ? `<p>${esc(l.note)}</p>` : ''}`)}
${on('ky', `<table class="stack"><thead><tr><th>Đến hạn</th><th>Khoản</th><th class="r">Phải trả (đ)</th><th class="r">Còn lại (đ)</th><th>Tình trạng</th></tr></thead><tbody>${c.obs.map(o => `<tr><td>${vn(o.due)}${o.l?.check?.due || l.check?.due && o.due === l.due ? ' (tạm tính)' : ''}${o.off && o.left ? `<small>${o.off}, trả chậm nhất ${vn(o.safe)}</small>` : ''}</td><td>${obText(o)}</td><td class="r">${fmt(o.amount)}</td><td class="r">${fmt(o.left)}</td><td>${o.left ? inText(o) : `Đã trả ${vn(o.settled)}${o.late ? `<small class="bad">trễ ${o.late} ngày</small>` : ''}`}</td></tr>`).join('')}</tbody></table>`)}
${on('xe', cars.length ? `<table class="stack"><thead><tr><th>Số xe</th><th>Dòng xe</th><th class="r">Tiền vay (đ)</th><th class="r">Còn nợ (đ)</th><th>Tình trạng</th></tr></thead><tbody>${cars.map(x => `<tr><td style="overflow-wrap:anywhere">${x.vin ? esc(x.vin) : '<span class="miss">Chưa có số xe</span>'}</td><td>${mod(x.model)}</td><td class="r">${x.amount ? fmt(x.amount) : 'Chưa rõ'}${x.est ? '<small>chia đều từ tổng</small>' : ''}</td><td class="r"><b>${x.left == null ? 'Chưa rõ' : fmt(x.left)}</b></td><td class="${x.st === 'sold' ? 'bad' : ''}">${CST[x.st]}${x.part ? '<small>đã trả một phần</small>' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="sm">Chưa nhập xe nào.</p>')}
${on('pt', `<h3 style="margin-top:0">Phiếu trả nợ</h3>${pays.length ? `<table class="stack"><thead><tr><th>Ngày</th><th class="r">Gốc (đ)</th><th class="r">Lãi (đ)</th><th class="r">Phạt (đ)</th><th>Ghi chú</th><th></th></tr></thead><tbody>${pays.map(([id, p]) => `<tr${p.void ? ' style="text-decoration:line-through;opacity:.6"' : ''}><td>${vn(p.date)}</td><td class="r">${fmt(p.principal || 0)}</td><td class="r">${fmt(Object.values(p.interest || {}).reduce((t, x) => t + x.amt, 0))}</td><td class="r">${fmt(p.penalty || 0)}</td><td>${esc(p.note)}</td><td class="r">${p.void ? 'Đã hủy' : `<button class="s" data-act="void" data-p="${esc(id)}">${S.f.ask === id ? 'Chắc chắn hủy' : 'Hủy phiếu'}</button>`}</td></tr>`).join('')}</tbody></table>` : '<p class="sm">Chưa ghi trả lần nào.</p>'}<h3>Phí phát sinh</h3>${fees.length ? `<table class="stack"><thead><tr><th>Ngày</th><th>Loại phí</th><th>Ghi chú</th><th class="r">Số tiền (đ)</th></tr></thead><tbody>${C.liveFees(l).map(f => `<tr><td>${vn(f.date)}</td><td>${FEE[f.type] || 'Phí khác'}</td><td>${esc(f.note)}</td><td class="r">${fmt(f.amount)}</td></tr>`).join('')}<tr><td><b>Cộng</b></td><td></td><td></td><td class="r"><b>${fmt(C.liveFees(l).reduce((t, f) => t + f.amount, 0))}</b></td></tr></tbody></table>` : '<p class="sm">Chưa có phí nào.</p>'}`)}`,
  `<button data-act="del" style="margin-right:auto">${S.f.ask === 'del' ? 'Chắc chắn xóa' : 'Xóa'}</button><button data-act="edit">Sửa, thêm phí</button>${c.closed ? '' : `<button class="p" data-act="pay" data-id="${esc(l.id)}" data-k="${esc(c.next?.key || '')}">Ghi trả nợ</button>`}`); };

const list = (h, a, cls = '') => a.length ? `<div class="note ${cls}"><b>${h}</b><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
const issues = () => ({ loan: loanIssues, pay: payIssues, bank: bankIssues }[S.f.type]());
const ERR = { code: /^(Chưa nhập số khế ước|Trùng khế ước)/, bank: /^Chưa chọn ngân hàng/, start: /^Ngày giải ngân/, due: /^(Ngày đến hạn|Thời hạn vay)/, principal: /^Số tiền giải ngân/, rate: /^Lãi suất phải/, intDay: /^Ngày trả lãi/, intFrom: /^Ngày "lãi/ };
const refresh = () => {
  const f = S.f; if (!f || f.type === 'detail' || f.type === 'login' || f.type === 'remind') return;
  const v = f.v, e = (k, t) => { const x = dlg.querySelector(`[data-e="${k}"]`); if (x) x.textContent = t; }, x = issues();
  for (const k of ['principal', 'limit', 'penalty', 'asset']) e(k, v[k] ? short(v[k]) : '');
  for (const k of ['start', 'due', 'date', 'expiry', 'intFrom']) e(k, C.validDate(v[k]) ? wd(v[k]) : '');
  if (f.type === 'loan') {
    for (const k in ERR) { const i = $('#f-' + k), bad = !!f.tried && x.er.some(t => ERR[k].test(t)); if (i) { i.classList.toggle('err', bad); i.setAttribute('aria-invalid', bad); } }
    if (C.validDate(v.due)) { const s = C.safeDate(v.due, S.opt.holidays); if (s !== v.due) e('due', `${wd(v.due)}. Ngân hàng nghỉ, trả chậm nhất ${wd(s)}`); }
    const ps = $('#past'), n = x.past; if (n && !ps.innerHTML) ps.innerHTML = `<div class="note"><b>Khoản vay đã có kỳ đến hạn trước hôm nay. Tình trạng các kỳ đó?</b>${[['ok', 'Đã trả đủ, đúng hạn'], ['no', 'Chưa trả hoặc trả trễ, tôi sẽ ghi từng kỳ']].map(([k, t]) => `<label class="ck"><input type="radio" name="past" id="f-past-${k}" data-f="past" value="${k}"${v.past === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`; else if (!n && !x.er.length) ps.innerHTML = '';
    $('#pv').innerHTML = x.c ? `<div class="pan" style="background:var(--bg);padding:12px 16px;margin:12px 0"><b>Kiểm tra trước khi lưu</b><dl><dt>Dư nợ trước vay</dt><dd>${fmt(x.a.before)} đ</dd><dt>Giải ngân</dt><dd>${fmt(x.L.principal)} đ</dd><dt>Dư nợ sau vay</dt><dd><b>${fmt(x.a.after)} đ</b></dd><dt>Kỳ hạn</dt><dd>${C.term(x.L.start, x.L.due)} (${C.diff(x.L.start, x.L.due)} ngày), ${x.c.short ? 'ngắn hạn' : 'trung, dài hạn'}</dd>${x.c.next ? `<dt>Kỳ phải trả đầu tiên</dt><dd>${wd(x.c.next.safe)}, ${x.c.next.kind === 'g' ? 'gốc' : 'lãi'} ${fmt(x.c.next.left)} đ</dd>` : ''}<dt>Tổng lãi tạm tính</dt><dd>${fmt(x.c.obs.filter(o => o.kind === 'l').reduce((t, o) => t + o.amount, 0))} đ</dd><dt>Nhóm nợ</dt><dd>${tag(x.c.group)} ${esc(x.c.why)}</dd></dl></div>` : '';
  }
  if (f.type === 'pay') $('#pv').innerHTML = x.c ? `<div class="pan" style="background:var(--bg);padding:12px 16px;margin:12px 0"><b>Sau khi ghi</b><dl><dt>Tổng ngân hàng thu</dt><dd><b>${fmt(x.p.principal + x.p.penalty + Object.values(x.p.interest).reduce((t, i) => t + i.amt, 0))} đ</b></dd><dt>Dư nợ gốc còn</dt><dd>${fmt(x.c.balance)} đ</dd>${x.p.principal ? C.liveCars(x.l).filter(c => x.c.carLeft[c.id] !== x.l.c.carLeft[c.id]).map(c => `<dt>Xe ${esc(c.vin || c.model || 'chưa có số')}</dt><dd>${x.c.carLeft[c.id] ? `còn nợ ${fmt(x.c.carLeft[c.id])} đ` : 'hết nợ'}</dd>`).join('') : ''}<dt>Tình trạng</dt><dd>${x.c.closed ? 'Tất toán' : x.c.days ? `<span class="bad">Vẫn quá hạn ${x.c.days} ngày, còn thiếu ${fmt(x.c.overdue)} đ</span>` : x.c.next ? `Kỳ tới ${vn(x.c.next.due)}, ${fmt(x.c.next.left)} đ` : ''}</dd><dt>Nhóm nợ</dt><dd>${tag(x.c.group)}</dd></dl></div>` : '';
  const key = x.wa.join('|'); if (f.ackKey !== key) f.ack = false; f.ackKey = key;
  $('#er').innerHTML = (f.tried ? list('Chưa lưu được:', x.er, 'e') : '') + (!x.er.length && x.wa.length ? list('Cần kiểm tra lại:', x.wa).replace(/<\/div>$/, `<label class="ck"><input type="checkbox" id="f-ack"${f.ack ? ' checked' : ''}><span>Tôi đã đối chiếu, vẫn lưu</span></label></div>`) : '');
};

// ---------- Lưu ----------
const busy = async (f, done) => { if (S.busy) return; S.busy = true; const b = $('#sv'); if (b) { b.disabled = true; b.textContent = S.f?.type === 'login' ? 'Đang kiểm tra…' : 'Đang lưu…'; }
  try { if (!S.store) throw {}; await f(); done?.(); } catch (e) { const t = errText(e); if (dlg.open && $('#er')) $('#er').innerHTML = list(S.f?.type === 'login' ? (S.f.mode === 'up' ? 'Chưa tạo được tài khoản:' : 'Chưa đăng nhập được:') : 'Chưa lưu:', [t], 'e'); else toast(t); } finally { S.busy = false; const x = $('#sv'); if (x && x === b) { x.disabled = false; x.textContent = S.f?.type === 'login' ? (S.f.mode === 'up' ? 'Tạo tài khoản' : 'Đăng nhập') : 'Lưu'; } } };
const save = () => {
  const f = S.f; f.tried = true; const x = issues(); refresh();
  if (x.er.length || (x.wa.length && !f.ack)) { (dlg.querySelector('.err') || $('#er')).scrollIntoView({ block: 'center' }); return; }
  if (f.type === 'bank') { const v = f.v, id = f.id || (f.nid ||= uid()); return busy(() => S.store.put('banks/' + id, { name: v.name.trim(), limit: v.limit || 0, asset: v.asset || 0, expiry: v.expiry || '', intDay: +v.intDay, note: v.note.trim() }), () => { close(); toast('Đã lưu ngân hàng.'); }); }
  if (f.type === 'pay') { const { p, l, c } = x, it = Object.values(p.interest).reduce((t, i) => t + i.amt, 0); return busy(() => S.store.patch('loans/' + l.id, { payments: { [f.pid]: p }, ...logOf(`Ghi trả ngày ${vn(p.date)}: gốc ${fmt(p.principal)} đ, lãi ${fmt(it)} đ${p.penalty ? `, phạt ${fmt(p.penalty)} đ` : ''}${c.closed ? '. Tất toán' : ''}`) }), () => { open({ type: 'detail', id: l.id }); toast(c.closed ? 'Khoản vay đã tất toán.' : 'Đã ghi nhận trả nợ.'); }); }
  const L = x.L;
  if (f.id) { const o = S.L.find(l => l.id === f.id), ch = [['code', 'số khế ước'], ['bank', 'ngân hàng', bankName], ['start', 'ngày giải ngân', vn], ['due', 'ngày đến hạn', vn], ['principal', 'số tiền', fmt], ['rate', 'lãi suất', n => dec(n, 4) + '%'], ['intDay', 'ngày trả lãi'], ['bankGroup', 'nhóm nợ báo']].filter(([k]) => (o[k] || 0) !== (L[k] || 0)).map(([k, t, g = String]) => `${t} ${g(o[k] ?? '')} → ${g(L[k])}`); return busy(() => S.store.patch('loans/' + f.id, { ...L, ...logOf('Sửa khoản vay' + (ch.length ? ': ' + ch.join('; ') : '')) }), () => { open({ type: 'detail', id: f.id }); toast('Đã lưu thay đổi.'); }); }
  const id = f.nid ||= uid(); S.mine.add(id);
  busy(() => S.store.put('loans/' + id, { ...L, payments: x.past && f.v.past === 'ok' ? pastPays(L) : {}, deleted: false, created: new Date().toISOString(), ...logOf(`Thêm khoản vay ${fmt(L.principal)} đ, đến hạn ${vn(L.due)}`) }), () => { close(); toast(`Đã thêm khoản vay ${L.code}, đến hạn ${vn(L.due)}.`, 'Tải lịch nhắc', () => ics(id)); });
};

let tt; const TO = $('#toast'), toast = (t, b, f) => { const x = TO; x.textContent = t; if (b) { const e = document.createElement('button'); e.className = 's'; e.textContent = b; e.onclick = () => { x.hidden = true; f(); }; x.append(e); } (dlg.open ? dlg : document.body).append(x); x.hidden = false; if (!calm) x.animate([{ opacity: 0, transform: 'translate(-50%,16px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' }); clearTimeout(tt); tt = setTimeout(() => x.hidden = true, b ? 12000 : 5000); };
dlg.addEventListener('close', () => document.body.append(TO));

// ---------- Tải tệp ----------
const file = (name, data) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: name.endsWith('.ics') ? 'text/calendar' : 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`Đã tải ${name}.`); };
const ics = id => {
  const E = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), fold = s => s.match(/.{1,24}/gu).join('\r\n '), z = s => s.replace(/-/g, ''), st = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = openObs().filter(o => (!id || o.l.id === id)).map(o => { const t = `${o.days ? 'QUÁ HẠN: ' : ''}Trả ${o.kind === 'g' ? 'gốc' : 'lãi'} ${fmt(o.left)} đ, ${bankName(o.l.bank)}, ${o.l.code}`, d = o.safe < S.now ? S.now : o.safe; return ['BEGIN:VEVENT', `UID:${o.l.id}-${o.key}@khoan-vay`, 'DTSTAMP:' + st, 'DTSTART;VALUE=DATE:' + z(d), 'DTEND;VALUE=DATE:' + z(C.add(d, 1)), 'SUMMARY:' + E(t), 'DESCRIPTION:' + E(`${o.l.check?.due && o.due === o.l.due ? 'NGÀY TẠM TÍNH, hỏi lại ngân hàng. ' : ''}Đến hạn ${wd(o.due)}. ${o.kind === 'l' ? 'Tiền lãi tạm tính.' : ''} Quá hạn từ 10 ngày là lên nhóm 2.`), ...['-P6DT16H', '-P2DT16H', '-PT16H', 'PT8H'].flatMap(a => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + E(t), 'TRIGGER:' + a, 'END:VALARM']), 'END:VEVENT'].map(fold).join('\r\n'); });
  if (!ev.length) return toast('Không có kỳ nào phải trả.');
  file(`lich-tra-no-${S.now}.ics`, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Khoan vay//VI', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n');
};
// Báo cáo Excel cho lãnh đạo: chỉ các khoản đang vay
const report = () => {
  const t = new Date(), p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value]));
  const c = (v, s = 'text', f) => ({ v, s, f }), day = d => C.diff('1899-12-30', d), L = Excel.col, add = (x, f) => x.reduce((n, y) => n + f(y), 0), head = (...a) => Object.assign(a.map(x => c(x, 'head')), { h: 36 });
  const op = S.L.filter(l => !l.c.closed), due = openObs(), banks = S.banks.map(b => ({ ...b, x: op.filter(l => l.bank === b.id).sort((a, b) => a.due < b.due ? -1 : 1) })).filter(b => b.x.length);
  if (!op.length) return toast('Không có khoản nào đang vay để báo cáo.');
  const lead = title => [Object.assign([c('BYD SÔNG LAM', 'h2')], { h: 20 }), Object.assign([c(title, 'title')], { h: 26 }), [c(`Lập lúc ${p.hour}:${p.minute}:${p.second}, ${wd(S.now)} (giờ Hà Nội). Đơn vị tiền: đồng.`, 'sub')]];
  const lack = l => C.liveCars(l).some(x => !x.vin) || !C.liveCars(l).length ? 'Chưa có số xe' : '', off = o => o.off ? `Trùng ${o.off}, trả chậm nhất ${vn(o.safe)}` : '';
  const tot = f => add(op, f), od = due.filter(o => o.days), sums = (x, k) => add(x.filter(o => o.kind === k), o => o.left), top = Math.max(...op.map(l => l.c.group)), n0 = due.filter(o => o.due === due.find(q => !q.days)?.due && !o.days);

  // 1. Tổng hợp
  const a = lead('BÁO CÁO TÌNH HÌNH VAY NGÂN HÀNG'); a.push([c(`Số liệu cập nhật lần cuối: ${S.store.updated() ? when(S.store.updated()) : ''}`, 'sub')], []);
  const kv = (k, v, s = 'bNum') => a.push([c(k, 'sub'), null, null, c(v, s)]);
  kv('Tổng dư nợ gốc', tot(l => l.c.balance)); kv(`Lãi chưa trả, tính đến ${vn(S.now)}`, tot(l => l.i.now));
  if (n0.length) { kv('Kỳ trả gần nhất', day(n0[0].due), 'bDate'); kv('Số tiền phải trả kỳ gần nhất', add(n0, o => o.left)); }
  kv('Phải trả trong 30 ngày tới', add(due.filter(o => !o.days && o.inDays <= 30), o => o.left));
  kv('Nợ quá hạn', od.length ? `${fmt(add(od, o => o.left))} đ, lâu nhất ${Math.max(...od.map(o => o.days))} ngày` : 'Không có', od.length ? 'bad' : 'bText'); kv('Nhóm nợ cao nhất (ước tính theo số ngày)', `Nhóm ${top}`, top > 1 ? 'bad' : 'bText');
  a.push([], [c('I. Dư nợ theo ngân hàng', 'h2')], head('Ngân hàng', 'Số khoản', 'Số tiền vay', 'Gốc đã trả', 'Dư nợ gốc', 'Lãi đến hôm nay', 'Hạn mức', 'Đã dùng hạn mức', 'Tài sản bảo đảm', 'Còn được vay theo tài sản'));
  const r1 = a.length + 1;
  for (const b of banks) { const r = a.length + 1, u = add(b.x, l => l.c.balance); a.push([c(b.name), c(b.x.length, 'int'), c(add(b.x, l => l.principal), 'num'), c(add(b.x, l => l.c.paid), 'num'), c(u, 'num', `C${r}-D${r}`), c(add(b.x, l => l.i.now), 'num'), c(b.limit || '', 'num'), b.limit ? c(u / b.limit, 'pct', `E${r}/G${r}`) : c('', 'pct'), c(b.asset || '', 'num'), b.asset ? c(b.asset - u, 'num', `I${r}-E${r}`) : c('', 'num')]); }
  const r2 = a.length, T = (k, v, s = 'tNum') => c(v, s, `SUM(${k}${r1}:${k}${r2})`), lim = add(banks, b => b.limit || 0), full = banks.every(b => b.limit), fa = banks.every(b => b.asset);
  a.push([c('Cộng', 'tText'), T('B', op.length, 'tInt'), T('C', tot(l => l.principal)), T('D', tot(l => l.c.paid)), T('E', tot(l => l.c.balance)), T('F', tot(l => l.i.now)), full ? T('G', lim) : c('', 'tNum'), full ? c(tot(l => l.c.balance) / lim, 'tPct', `E${r2 + 1}/G${r2 + 1}`) : c('', 'tPct'), fa ? T('I', add(banks, b => b.asset)) : c('', 'tNum'), fa ? T('J', add(banks, b => b.asset) - tot(l => l.c.balance)) : c('', 'tNum')]);
  const merge = []; for (const b of banks) if (b.note) { a.push(Object.assign([c(`${b.name}: ${b.note}`, 'note')], { h: 16 * Math.ceil(b.note.length / 150) + 4 })); merge.push(`A${a.length}:J${a.length}`); }
  a.push([], [c('II. Các đợt phải trả', 'h2')], head('Ngày phải trả', 'Còn (ngày)', 'Ngân hàng', 'Gốc', 'Lãi', 'Cộng phải trả', 'Thứ'));
  const m = new Map(); for (const o of due) { const k = o.due + '|' + o.l.bank; m.has(k) ? m.get(k).push(o) : m.set(k, [o]); }
  const s1 = a.length + 1; for (const k of [...m.keys()].sort()) { const x = m.get(k), d = x[0].due, r = a.length + 1; a.push([c(day(d), 'date'), c(C.diff(S.now, d), 'int'), c(bankName(x[0].l.bank)), c(sums(x, 'g'), 'num'), c(sums(x, 'l'), 'num'), c(add(x, o => o.left), 'num', `D${r}+E${r}`), c(DW[C.dow(d)]), off(x[0]) ? c(off(x[0]), 'sub') : null]); }
  const s2 = a.length, Q = (k, v) => c(v, 'tNum', `SUM(${k}${s1}:${k}${s2})`); a.push([c('Cộng', 'tText'), c('', 'tText'), c('', 'tText'), Q('D', sums(due, 'g')), Q('E', sums(due, 'l')), Q('F', add(due, o => o.left)), c('', 'tText')]);
  a.push([c('Lãi là số tạm tính theo dư nợ hiện tại và lãi suất hiện hành; số chính thức theo ngân hàng thu.', 'note')]); merge.push(`A${a.length}:J${a.length}`);

  // 2. Khoản vay
  const b = lead('CHI TIẾT CÁC KHOẢN ĐANG VAY'); b.push([], head('STT', 'Ngân hàng', 'Số khế ước', 'Xe', 'Ngày giải ngân', 'Ngày đến hạn', 'Kỳ hạn', 'Còn (ngày)', 'Lãi suất (%/năm)', 'Số tiền vay', 'Gốc đã trả', 'Dư nợ gốc', 'Lãi đến hôm nay', 'Kỳ trả tới', 'Phải trả kỳ tới', 'Nhóm nợ', 'Ghi chú'));
  const bh = b.length, subs = []; let n = 0;
  for (const k of banks) { const r = b.length + 1;
    for (const l of k.x) { const q = {}, w = b.length + 1, nx = l.c.next, z = nx ? l.c.open.filter(o => o.due === nx.due) : []; for (const x of C.liveCars(l)) if (x.model) q[x.model] = (q[x.model] || 0) + 1;
      b.push([c(++n, 'int'), c(k.name), c(l.code), c(Object.entries(q).map(([t, i]) => `${i} ${t}`).join(', ')), c(day(l.start), 'date'), c(day(l.due), 'date'), c(C.term(l.start, l.due)), c(C.diff(S.now, l.due), 'int'), c(C.rateAt(l, S.now), 'rate'), c(l.principal, 'num'), c(l.c.paid, 'num'), c(l.c.balance, 'num', `J${w}-K${w}`), c(l.i.now, 'num'), nx ? c(day(nx.due), 'date') : c(''), c(add(z, o => o.left), 'num'), c(l.c.group, 'int'), c([l.c.days ? `Quá hạn ${l.c.days} ngày` : '', lack(l), ...Object.values(l.check || {}).filter(Boolean)].filter(Boolean).join('. '))]); }
    const e = b.length, U = (i, v) => c(v, 'tNum', `SUM(${L(i)}${r}:${L(i)}${e})`); subs.push(e + 1);
    b.push([c('', 'tText'), c(`Cộng ${k.name}`, 'tText'), c(`${k.x.length} khoản`, 'tText'), ...Array(6).fill(c('', 'tText')), U(9, add(k.x, l => l.principal)), U(10, add(k.x, l => l.c.paid)), U(11, add(k.x, l => l.c.balance)), U(12, add(k.x, l => l.i.now)), c('', 'tText'), U(14, add(k.x, l => add(l.c.open.filter(o => o.due === l.c.next?.due), o => o.left))), c('', 'tText'), c('', 'tText')]); }
  const V = (i, v) => c(v, 'tNum', subs.map(r => L(i) + r).join('+')); b.push([c('', 'tText'), c('Tổng cộng', 'tText'), c(`${op.length} khoản`, 'tText'), ...Array(6).fill(c('', 'tText')), V(9, tot(l => l.principal)), V(10, tot(l => l.c.paid)), V(11, tot(l => l.c.balance)), V(12, tot(l => l.i.now)), c('', 'tText'), V(14, tot(l => add(l.c.open.filter(o => o.due === l.c.next?.due), o => o.left))), c('', 'tText'), c('', 'tText')]);

  // 3. Lịch trả nợ từng khế ước
  const d = lead('LỊCH TRẢ NỢ TỪNG KHẾ ƯỚC'); d.push([], head('STT', 'Ngày phải trả', 'Thứ', 'Còn (ngày)', 'Ngân hàng', 'Số khế ước', 'Nội dung', 'Số tiền', 'Ghi chú')); const dh = d.length;
  [...due].sort((x, y) => x.due < y.due ? -1 : x.due > y.due ? 1 : 0).forEach((o, i) => d.push([c(i + 1, 'int'), c(day(o.due), 'date'), c(DW[C.dow(o.due)]), c(C.diff(S.now, o.due), 'int'), c(bankName(o.l.bank)), c(o.l.code), c(o.kind === 'g' ? 'Trả gốc' : `Lãi ${vn(o.start)} đến ${vn(o.due)}`), c(o.left, 'num'), c([o.days ? `Quá hạn ${o.days} ngày` : '', off(o)].filter(Boolean).join('. '))]));
  d.push([...Array(6).fill(c('', 'tText')), c('Cộng', 'tText'), c(add(due, o => o.left), 'tNum', `SUM(H${dh + 1}:H${d.length})`), c('', 'tText')]);

  // 4. Xe
  const e = lead('XE THEO KHẾ ƯỚC'); e.push([c('Gốc đã trả được trừ theo xe từ trên xuống trong từng khế ước.', 'sub')], head('STT', 'Ngân hàng', 'Số khế ước', 'Số khung', 'Dòng xe', 'Tiền vay', 'Còn nợ', 'Tình trạng')); const eh = e.length, cars = carList(); n = 0;
  for (const k of banks) for (const l of k.x) for (const x of cars.filter(x => x.l.id === l.id)) e.push([c(++n, 'int'), c(k.name), c(l.code), c(x.vin || ''), c(x.model || ''), c(x.amount || '', 'num'), c(x.left ?? '', 'num'), c([x.st === 'paid' ? 'Đã hết nợ' : x.part ? 'Đã trả một phần' : 'Chưa trả', x.sold ? 'đã bán' : '', x.est ? 'tiền vay chia đều' : '', x.vin ? '' : 'chưa có số xe'].filter(Boolean).join(', '))]);
  const cs = cars.filter(x => !x.l.c.closed); if (n) e.push([...Array(4).fill(c('', 'tText')), c('Cộng', 'tText'), c(add(cs, x => x.amount || 0), 'tNum', `SUM(F${eh + 1}:F${e.length})`), c(add(cs, x => x.left || 0), 'tNum', `SUM(G${eh + 1}:G${e.length})`), c('', 'tText')]);

  file(`Bao-cao-vay-BYD-Song-Lam-${S.now}-${p.hour}${p.minute}.xlsx`, Excel.make([
    { name: 'Tổng hợp', cols: [16, 11, 18, 18, 18, 18, 18, 13, 18, 18], rows: a, merge },
    { name: 'Khoản vay', cols: [6, 19, 16, 16, 13, 13, 11, 9, 10, 18, 17, 18, 16, 13, 16, 8, 24], rows: b, freeze: bh, repeat: bh },
    { name: 'Lịch trả nợ', cols: [6, 14, 11, 9, 13, 16, 32, 18, 40], rows: d, freeze: dh, repeat: dh },
    { name: 'Xe', cols: [6, 13, 16, 24, 14, 17, 17, 32], rows: e, freeze: eh, repeat: eh }]));
};

// ---------- Sự kiện ----------
const enterBy = (how, msg) => { const u = $('#f-user').value.trim().toLowerCase(), c = $('#f-code')?.value.trim() || '', k = !!$('#f-keep')?.checked, ask = !!$('#f-code'); let np = false; busy(async () => { if (!u || ask && !c) throw { code: 'empty' }; if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) throw { code: 'username' }; try { await S.store[how](u, c, k); } catch (e) { if (e.code !== 'needpass') throw e; np = true; } }, () => { if (np) { S.f.np = true; S.f.u = u; S.busy = false; drawDlg(); return $('#f-code')?.focus(); } S.edit = S.store.can(); close(); render(); toast(msg); }); };
const acts = {
  login: () => open({ type: 'login' }), signup: () => open({ type: 'login', mode: 'up' }), ghlogin: () => open({ type: 'login', mode: 'gh' }),
  dosignin: () => enterBy('signin', 'Đã đăng nhập. Bạn được xem và sửa.'), dosignup: () => enterBy('signup', 'Đã tạo tài khoản. Bạn được xem và sửa.'),
  users: () => loadUsers(),
  lock: d => busy(() => S.store.admin('/lock', { id: d.id, locked: d.on === '1' }), () => { toast(d.on === '1' ? 'Đã khóa username này. Đổi pass công ty nếu không muốn họ tạo username khác.' : 'Đã mở khóa.'); loadUsers(); }),
  rmuser: d => { if (S.askU !== d.id) { S.askU = d.id; drawUsers(); return; } S.askU = ''; busy(() => S.store.admin('/remove', { id: d.id }), () => { toast('Đã xóa tài khoản.'); loadUsers(); }); },
  dologin: () => { const t = $('#f-tok').value.trim(), k = $('#f-keep').checked; if (!t) return $('#f-tok').focus(); busy(() => S.store.login(t, k), () => { S.edit = S.store.can(); close(); render(); toast(S.edit ? 'Đã đăng nhập. Bạn được xem và sửa.' : 'Đã đăng nhập. Bạn được xem, không sửa.'); }); },
  logout: () => { S.store.logout(); S.edit = false; S.users = null; S.usersErr = ''; S.err = ''; render(); toast('Đã đăng xuất.'); },
  newloan() { if (!S.banks.length) { open({ type: 'bank', v: { name: '', limit: 0, expiry: '', intDay: 25, note: '' } }); return toast('Thêm ngân hàng trước, rồi nhập khoản vay.'); } open({ type: 'loan', v: newLoan() }); },
  newbank: () => open({ type: 'bank', v: { name: '', limit: 0, expiry: '', intDay: 25, note: '' } }),
  editbank: d => { const b = S.banks.find(x => x.id === d.id); open({ type: 'bank', id: b.id, v: { name: b.name, limit: b.limit, asset: b.asset || 0, expiry: b.expiry, intDay: b.intDay, note: b.note || '' } }); },
  delbank: () => { if (!S.f.ask) { S.f.ask = 1; return toast('Bấm Xóa lần nữa để xóa ngân hàng này.'); } busy(() => S.store.del('banks/' + S.f.id), () => { close(); toast('Đã xóa ngân hàng.'); }); },
  detail: d => open({ type: 'detail', id: d.id }), edit: () => { const l = S.L.find(x => x.id === S.f.id); open({ type: 'loan', id: l.id, v: toV(l) }); },
  pay: d => openPay(d.id, d.k), x: () => { if (S.f.dirty && !S.f.sure) { S.f.sure = 1; toast('Còn dữ liệu chưa lưu. Bấm lần nữa để bỏ.'); } else close(); }, save,
  term: d => { const v = S.f.v; if (C.validDate(v.start)) { v.due = C.addMonths(v.start, +d.n); S.f.dirty = 1; drawDlg(); } },
  add: d => { const a = S.f.v[d.a]; a.push(d.a === 'cars' ? { id: uid(), vin: '', model: a.at(-1)?.model || '', color: '', amount: 0 } : d.a === 'fees' ? { id: uid(), type: 'upas', date: C.validDate(S.f.v.start) ? S.f.v.start : S.now, amount: 0, note: '' } : d.a === 'rates' ? { from: '', rate: '' } : { date: a.at(-1)?.date ? C.addMonths(a.at(-1).date, 1) : '', amount: a.at(-1)?.amount || 0 }); S.f.dirty = 1; drawDlg(); dlg.querySelector(`[data-a="${d.a}"][data-i="${a.length - 1}"]`)?.focus(); },
  rm: d => { S.f.v[d.a].splice(+d.i, 1); S.f.dirty = 1; drawDlg(); },
  sumcars: () => { S.f.v.principal = S.f.v.cars.reduce((t, c) => t + (c.amount || 0), 0); drawDlg(); },
  even: () => { const v = S.f.v; if (!C.validDate(v.start) || !C.validDate(v.due) || !v.principal) return toast('Nhập ngày giải ngân, ngày đến hạn và số tiền trước.'); const ds = [], day = +v.due.slice(8); for (let i = 1; i < 480; i++) { const d = C.addMonths(v.start, i, day); if (d >= v.due) break; ds.push(d); } ds.push(v.due); const one = Math.floor(v.principal / ds.length / 1000) * 1000; v.schedule = ds.map((date, i) => ({ date, amount: i < ds.length - 1 ? one : v.principal - one * (ds.length - 1) })); drawDlg(); },
  allp: () => { const l = payLoan(); S.f.v.principal = l.c.balance; S.f.dirty = 1; drawDlg(); },
  void: d => { if (S.f.ask !== d.p) { S.f.ask = d.p; return drawDlg(); } const id = S.f.id, p = S.L.find(l => l.id === id).payments[d.p], t = C.calc({ ...S.L.find(l => l.id === id), payments: { ...S.L.find(l => l.id === id).payments, [d.p]: { ...p, void: true } } }, S.now, S.opt); S.f.ask = ''; if (t.orphans.length) return toast('Hủy các phiếu lãi liên quan trước.'); busy(() => S.store.patch('loans/' + id, { payments: { [d.p]: { void: true } }, ...logOf(`Hủy phiếu trả ngày ${vn(p.date)}, gốc ${fmt(p.principal || 0)} đ`) }), () => toast('Đã hủy phiếu, dư nợ tính lại.')); },
  del: () => { if (S.f.ask !== 'del') { S.f.ask = 'del'; return drawDlg(); } const id = S.f.id; busy(() => S.store.patch('loans/' + id, { deleted: true, ...logOf('Xóa khoản vay') }), () => { close(); toast('Đã xóa khoản vay.', 'Hoàn tác', () => acts.undel({ id })); }); },
  undel: d => { const l = S.loans.find(x => x.id === d.id), e = C.checkLoan(l, S.loans.filter(x => !x.deleted), l.id); if (e.length) return toast(e[0]); busy(() => S.store.patch('loans/' + d.id, { deleted: false, ...logOf('Khôi phục khoản vay') }), () => toast('Đã khôi phục.')); },
  sold: d => { const l = S.L.find(x => x.id === d.id), c = l.cars[d.c], k = d.id + '/' + d.c;
    if (!c.sold && S.askS !== k) { S.askS = k; render(); setTimeout(() => { if (S.askS === k) { S.askS = ''; render(); } }, 6000); return; } S.askS = ''; busy(() => S.store.patch('loans/' + d.id, { cars: { [d.c]: { sold: c.sold ? '' : S.now } }, ...logOf(`${c.sold ? 'Bỏ đánh dấu bán' : 'Đánh dấu đã bán'} xe ${c.vin}`) }), () => toast(c.sold ? 'Đã bỏ đánh dấu bán.' : 'Đã đánh dấu bán. Nhớ trả nợ ngân hàng cho xe này.')); },
  theme: () => { theme(theme() === 'dark' ? 'light' : 'dark'); render(); },
  goday: d => { if (d.id) return open({ type: 'detail', id: d.id, tab: 'ky' }); S.hz = Math.max(S.hz, [30, 60, 90].find(n => +d.d <= n) || 3650); render(); const e = document.getElementById('ngay-' + d.k); e?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); e?.focus({ preventScroll: true }); },
  sort: d => { S.sort = d.k; render(); }, cols: () => { S.gon = !S.gon; LS('byd-gon', S.gon ? '1' : '0'); render(); },
  fold: d => { S.fold.has(d.id) ? S.fold.delete(d.id) : S.fold.add(d.id); render(); },
  foldall: () => { const x = [...document.querySelectorAll('#tc button.fold')].map(b => b.dataset.id), all = x.every(k => S.fold.has(k)); for (const k of x) all ? S.fold.delete(k) : S.fold.add(k); render(); },
  tab: d => { S.f.tab = d.t; S.f.ask = ''; drawDlg(); dlg.scrollTop = 0; $('#tab-' + d.t)?.focus(); },
  clearcars: () => { S.cm = S.ck = S.cq = ''; render(); },
  share: async () => { const u = location.origin + location.pathname; try { await navigator.clipboard.writeText(u); toast('Đã sao chép đường dẫn.'); } catch { toast(u); } },
  remind: () => open({ type: 'remind' }),
  noti: async () => { if (mem(NOTI) === '1' && Notification.permission === 'granted') { mem(NOTI, '0'); toast('Đã tắt thông báo trên máy này.'); } else { const p = await Notification.requestPermission(); if (p !== 'granted') { toast('Trình duyệt chưa cho phép thông báo.'); } else { mem(NOTI, '1'); mem(NOTI + '-ngay', S.now); toast(await notify('Đã bật nhắc nhở trên máy này.', 'han') ? 'Đã bật thông báo.' : 'Chưa hiện được thông báo trên máy này.'); } } if (S.f?.type === 'remind') drawDlg(); },
  ics: () => ics(), report, json: () => file(`du-lieu-khoan-vay-${S.now}.json`, JSON.stringify({ ngay: S.now, banks: S.banks, loans: S.loans, settings: S.set }, null, 1)),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; e.preventDefault(); const k = b.dataset.act; if (EDIT.has(k) && !S.edit) return toast('Tài khoản này chỉ được xem, không được sửa.'); acts[k](b.dataset); });
document.addEventListener('keydown', e => { if (e.key !== 'Enter' || S.f?.type !== 'login' || !/^f-(tok|user|code)$/.test(e.target.id)) return; e.preventDefault(); acts[S.f.mode === 'up' ? 'dosignup' : S.f.mode === 'gh' ? 'dologin' : 'dosignin'](); });
const money = el => { const n = el.value.slice(el.selectionStart).replace(/\D/g, '').length, v = digits(el.value); el.value = v ? fmt(v) : ''; let p = el.value.length, k = n; while (k && p) if (/\d/.test(el.value[--p])) k--; el.setSelectionRange(p, p); return v; };
document.addEventListener('paste', e => { const el = e.target;
  // Dán cả cột số xe từ Excel: tự điền lần lượt xuống các xe
  if (el.dataset?.f === 'vin') { const r = e.clipboardData.getData('text').split(/[\r\n]+/).map(x => x.split('\t')[0].trim()).filter(Boolean); if (r.length < 2) return; e.preventDefault(); const a = S.f.v.cars, i = +el.dataset.i; r.forEach((x, j) => { a[i + j] ||= { id: uid(), vin: '', model: a[i].model, color: '', amount: a[i].amount }; a[i + j].vin = x; }); S.f.dirty = 1; drawDlg(); return toast(`Đã điền ${r.length} số xe.`); }
  if (el.dataset?.m === undefined) return; e.preventDefault(); el.value = e.clipboardData.getData('text').trim().replace(/[.,]\d{1,2}(?=\D*$)/, ''); el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset, f = S.f;
  if (t.id === 'q') { S.q = t.value; return render(); } if (t.id === 'cq') { S.cq = t.value; return render(); } if (t.id === 'lq') { S.lq = t.value; return render(); }
  if (!f || f.type === 'detail' || f.type === 'login' || !dlg.contains(t)) return;
  if (t.id === 'f-ack') { f.ack = t.checked; return; }
  f.dirty = 1; f.sure = 0; const val = d.m !== undefined ? money(t) : t.value;
  if (d.q) { const o = S.loans.find(l => l.id === f.id); f.v.check[d.q] = t.checked ? '' : o.check[d.q]; }
  else if (d.int) { const x = f.v.int[d.int]; if (d.k === 'amt') { x.amt = val; x.touched = 1; } else { x[d.k] = t.checked; if (d.k === 'on') { x.tick = 1; $('#ints').innerHTML = intRows(); document.getElementById(t.id)?.focus(); } } }
  else if (d.a) f.v[d.a][+d.i][d.f] = val;
  else if (d.f) { f.v[d.f] = val; if (f.type === 'pay' && (d.f === 'principal' || d.f === 'date')) $('#ints').innerHTML = intRows();
    if (f.type === 'loan' && d.f === 'bank') { const b = S.banks.find(x => x.id === val); if (b?.intDay && !['end', 'none'].includes(f.v.intMode)) { f.v.intDay = b.intDay; $('#f-intDay').value = b.intDay; } }
    if (d.f === 'intMode' || d.f === 'mode') { drawDlg(); document.getElementById(t.id)?.focus(); return; } }
  refresh();
});
document.addEventListener('change', e => { const t = e.target; if (t.id === 'hz') S.hz = +t.value; else if (t.id === 'fb') S.fb = t.value; else if (t.id === 'cs') S.cs = t.value; else if (t.id === 'cm') S.cm = t.value; else if (t.id === 'ck') S.ck = t.value; else return; render(); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id !== 'sf') return; if (!S.edit) return toast('Tài khoản này chỉ được xem, không được sửa.'); const pen = +$('#s-pen').value, ls = $('#s-hol').value.split('\n').map(x => x.trim()).filter(Boolean), hs = ls.map(x => { const m = x.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}` : ''; }), er = []; if (!(pen >= 100 && pen <= 150)) er.push('Lãi phạt phải từ 100 đến 150.'); hs.forEach((h, i) => C.validDate(h) || er.push(`Ngày ${ls[i]} không đúng dạng ngày/tháng/năm.`)); $('#s-er').innerHTML = list('Chưa lưu được:', er, 'e'); if (!er.length) busy(() => S.store.put('settings/main', { penalty: pen, holidays: [...new Set(hs)].sort() }), () => toast('Đã lưu cài đặt.')); });
const route = () => { const h = location.hash.slice(1); S.view = ['tong-quan', 'tinh-hinh', 'khoan-vay', 'xe', 'ngan-hang', 'nhat-ky', 'cai-dat'].includes(h) ? h : 'tong-quan'; render(); };
addEventListener('hashchange', () => { shut(); route(); scrollTo(0, 0); });
// Đồng hồ theo giờ Hà Nội, dù máy đặt múi giờ khác
const clk = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const clock = () => { const n = C.today(); $('#clk').innerHTML = `<b>${clk.format(new Date())}</b><small><span>${DW[C.dow(n)]}, </span>${vn(n)}</small>`; if (n !== S.now) tick(); };
document.addEventListener('click', e => { const m = $('#menu'); if (m?.open && (!m.contains(e.target) || e.target.closest('a'))) shut(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#menu')?.open) { shut(); $('#menu summary').focus(); } });
// Qua nửa đêm (giờ Việt Nam) thì tính lại số ngày
const tick = () => { const n = C.today(); if (n !== S.now) { S.now = n; render(); if (S.f) ['detail', 'remind'].includes(S.f.type) ? drawDlg() : refresh(); daily(); } };
setInterval(tick, 20000); clock(); setInterval(clock, 1000); document.addEventListener('visibilitychange', tick);
addEventListener('beforeunload', e => { if (S.f?.dirty) e.preventDefault(); });

// ---------- Khởi động ----------
const listen = c => S.store.listen(c, d => {
  const old = c === 'loans' && S.got.loans ? new Set(S.loans.map(l => l.id)) : null;
  if (c === 'settings') S.set = d.find(x => x.id === 'main') || {}; else S[c] = c === 'banks' ? d.sort((a, b) => a.name.localeCompare(b.name, 'vi')) : d;
  S.got[c] = true; if (!ready()) return;
  render(); if (['detail', 'remind'].includes(S.f?.type) && dlg.open) drawDlg(); daily();
  if (old && g) for (const l of S.loans) if (!old.has(l.id) && !S.mine.has(l.id)) { toast(`Khoản vay mới: ${l.code}, ${short(l.principal)}, đến hạn ${vn(l.due)}.`); notify('Có khoản vay mới vừa được thêm. Mở trang để xem.', 'moi'); }
});
const g = Store.where();
S.store = g ? Store.github(g) : Store.memory(); S.local = !g; S.edit = !g; if (!g) window.__S = S;
for (const c of ['banks', 'settings', 'loans']) listen(c);
route();
if (!g) S.store.start(); else S.store.start(code => { S.err = code; S.edit = S.store.can(); render(); });
}
