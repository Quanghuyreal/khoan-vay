/* Lõi tính toán khoản vay: ngày, ngày nghỉ, lãi, quá hạn, nhóm nợ.
   Ngày luôn là chuỗi YYYY-MM-DD; tiền luôn là số nguyên đồng. */
const Core = (() => {
  // ---------- Ngày ----------
  const DAY = 864e5;
  const num = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
  const str = n => new Date(n * DAY).toISOString().slice(0, 10);
  const validDate = s => typeof s === 'string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) && str(num(s)) === s;
  const diff = (a, b) => num(b) - num(a);            // số ngày từ a đến b
  const add = (s, n) => str(num(s) + n);
  const dow = s => (num(s) + 4) % 7;                 // 0 = Chủ nhật
  const pad = n => String(n).padStart(2, '0');
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Cộng tháng, ngày 31 lùi về cuối tháng nếu tháng đó không có ngày 31
  const addMonths = (s, k, day) => {
    let [y, m, d] = s.split('-').map(Number);
    d = day || d; const t = y * 12 + m - 1 + k; y = Math.floor(t / 12); m = t % 12 + 1;
    return `${y}-${pad(m)}-${pad(Math.min(d, dim(y, m)))}`;
  };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  // ---------- Âm lịch Việt Nam (thuật toán Hồ Ngọc Đức, múi giờ 7) ----------
  const INT = Math.floor, PI = Math.PI;
  const jdn = s => num(s) + 2440588;
  const newMoon = k => {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, r = PI / 180;
    let J = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    J += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * r);
    const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    const Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    let C = (0.1734 - 0.000393 * T) * Math.sin(M * r) + 0.0021 * Math.sin(2 * r * M);
    C = C - 0.4068 * Math.sin(Mp * r) + 0.0161 * Math.sin(r * 2 * Mp) - 0.0004 * Math.sin(r * 3 * Mp);
    C = C + 0.0104 * Math.sin(r * 2 * F) - 0.0051 * Math.sin(r * (M + Mp)) - 0.0074 * Math.sin(r * (M - Mp));
    C = C + 0.0004 * Math.sin(r * (2 * F + M)) - 0.0004 * Math.sin(r * (2 * F - M)) - 0.0006 * Math.sin(r * (2 * F + Mp));
    C = C + 0.0010 * Math.sin(r * (2 * F - Mp)) + 0.0005 * Math.sin(r * (2 * Mp + M));
    const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return INT(J + C - dt + 0.5 + 7 / 24);
  };
  const sunLong = jd => {
    const T = (jd - 2451545.5 - 7 / 24) / 36525, T2 = T * T, r = PI / 180;
    const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    let D = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(r * M);
    D += (0.019993 - 0.000101 * T) * Math.sin(r * 2 * M) + 0.000290 * Math.sin(r * 3 * M);
    let L = (L0 + D) * r; L -= PI * 2 * INT(L / (PI * 2));
    return INT(L / PI * 6);
  };
  const month11 = y => {
    const off = jdn(`${y}-12-31`) - 2415021, k = INT(off / 29.530588853);
    const nm = newMoon(k); return sunLong(nm) >= 9 ? newMoon(k - 1) : nm;
  };
  // Ngày dương của mồng d tháng m (m thường, không nhuận) năm âm lịch y
  const lunar = (d, m, y) => {
    const a = m < 11 ? month11(y - 1) : month11(y), b = m < 11 ? month11(y) : month11(y + 1);
    const k = INT(0.5 + (a - 2415021.076998695) / 29.530588853);
    let off = m - 11; if (off < 0) off += 12;
    if (b - a > 365) {
      let i = 1, arc = sunLong(newMoon(k + 1)), last;
      do { last = arc; i++; arc = sunLong(newMoon(k + i)); } while (arc !== last && i < 14);
      if (off >= i - 1) off++;
    }
    return str(newMoon(k + off) + d - 1 - 2440588);
  };

  // ---------- Ngày ngân hàng nghỉ ----------
  const hc = {};
  const holidays = y => {
    if (hc[y]) return hc[y];
    const h = { [`${y}-01-01`]: 'Tết Dương lịch', [`${y}-04-30`]: 'lễ 30/4', [`${y}-05-01`]: 'lễ 1/5', [`${y}-09-01`]: 'lễ Quốc khánh', [`${y}-09-02`]: 'lễ Quốc khánh', [`${y}-09-03`]: 'lễ Quốc khánh' };
    if (y >= 2026) h[`${y}-11-24`] = 'Ngày Văn hóa Việt Nam';
    h[lunar(10, 3, y)] = 'Giỗ Tổ Hùng Vương';
    const tet = lunar(1, 1, y);
    for (let i = -2; i <= 4; i++) h[add(tet, i)] = 'Tết Nguyên đán';  // thận trọng: 29 Chạp đến mồng 5
    return hc[y] = h;
  };
  const offReason = (s, extra = []) => {
    const h = holidays(+s.slice(0, 4))[s]; if (h) return h;
    if (extra.includes(s)) return 'ngày nghỉ';
    const d = dow(s); return d === 0 ? 'Chủ nhật' : d === 6 ? 'Thứ Bảy' : '';
  };
  // Ngày làm việc cuối cùng không muộn hơn ngày đến hạn
  const safeDate = (s, extra) => { while (offReason(s, extra)) s = add(s, -1); return s; };

  // ---------- Nhóm nợ: Điều 10 Thông tư 31/2024/TT-NHNN ----------
  // rs: '' không cơ cấu; 'A' điều chỉnh kỳ hạn lần 1; 'B' gia hạn nợ lần 1; '2' lần 2; '3' lần 3 trở lên
  const groupOf = (days, rs = '') => {
    if (rs === '3') return 5;
    if (rs === '2') return days > 0 ? 5 : 4;
    if (rs === 'A' || rs === 'B') return days > 90 ? 5 : days > 0 ? 4 : rs === 'A' ? 2 : 3;
    return days > 360 ? 5 : days > 180 ? 4 : days > 90 ? 3 : days >= 10 ? 2 : 1;
  };
  // Mốc nhảy nhóm kế tiếp, tính từ ngày đến hạn chưa trả
  const nextJump = (due, days, rs = '') => {
    const g = groupOf(days, rs); if (g === 5) return null;
    for (const t of [1, 10, 91, 181, 361]) if (t > days && groupOf(t, rs) > g) return { date: add(due, t), group: groupOf(t, rs) };
    return null;
  };

  // ---------- Khoản vay ----------
  const vals = o => Object.values(o || {});
  const livePays = loan => vals(loan.payments).filter(p => !p.void).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.at || '') < String(b.at || '') ? -1 : 1);
  const liveCars = loan => Object.entries(loan.cars || {}).filter(([, c]) => !c.removed).map(([id, c]) => ({ id, ...c })).sort((a, b) => (a.n || 0) - (b.n || 0));
  // Xe chưa rõ tiền vay: chia đều phần giải ngân còn lại, đồng lẻ dồn vào các xe cuối để tổng khớp tuyệt đối
  const splitCars = loan => {
    const cs = liveCars(loan), un = cs.filter(c => !(c.amount > 0)), left = loan.principal - cs.reduce((t, c) => t + (c.amount || 0), 0);
    if (!un.length || left < un.length) return loan.cars || {};
    const base = Math.floor(left / un.length), odd = left - base * un.length, out = { ...loan.cars };
    un.forEach((c, i) => out[c.id] = { ...loan.cars[c.id], amount: base + (i >= un.length - odd ? 1 : 0), est: un.length > 1 });
    return out;
  };
  // Gốc đã trả trừ dần theo xe từ trên xuống: hết nợ xe trên mới đến xe dưới. null = chưa rõ tiền vay của xe
  const carDebt = loan => {
    let r = livePays(loan).reduce((t, p) => t + (p.principal || 0), 0); const done = r >= loan.principal, out = {};
    for (const c of liveCars({ cars: splitCars(loan) })) { const a = c.amount || 0, x = Math.min(a, r); r -= x; out[c.id] = done ? 0 : a ? a - x : null; }
    return out;
  };
  const installments = loan => loan.mode === 'schedule' ? [...(loan.schedule || [])].sort((a, b) => a.date < b.date ? -1 : 1) : [{ date: loan.due, amount: loan.principal }];
  const rateAt = (loan, s) => { let r = loan.rate, f = ''; for (const x of loan.rates || []) if (x.from <= s && x.from >= f) { r = x.rate; f = x.from; } return r; };

  const interestDates = loan => {
    if (loan.intMode === 'none') return [];          // chưa có thông tin kỳ lãi: không tự đặt hạn
    if (loan.intMode === 'end') return [loan.due];
    const step = loan.intMode === 'quarterly' ? 3 : 1, out = [];
    let first = addMonths(loan.start, 0, loan.intDay), k = 0;
    if (first <= loan.start) k = 1;
    if (step === 3) k += 2;
    for (let i = k; i < 1200; i += step) { const d = addMonths(loan.start, i, loan.intDay); if (d >= loan.due) break; out.push(d); }
    out.push(loan.due); return out;
  };

  // Lãi từ ngày a (tính) đến ngày b (không tính): Σ dư nợ cuối ngày × lãi suất / cơ sở ngày
  const interest = (loan, pays, a, b, balFn) => {
    if (a >= b) return 0;
    const bal = balFn || (s => loan.principal - pays.reduce((t, p) => t + (p.date <= s ? p.principal || 0 : 0), 0));
    const cut = new Set([a, b]);
    for (const p of pays) if (p.date > a && p.date < b) cut.add(p.date);
    for (const x of loan.rates || []) if (x.from > a && x.from < b) cut.add(x.from);
    const c = [...cut].sort(); let sum = 0n;   // số nguyên lớn, không có sai số làm tròn
    for (let i = 0; i < c.length - 1; i++) sum += BigInt(bal(c[i])) * BigInt(Math.round(rateAt(loan, c[i]) * 1e4)) * BigInt(diff(c[i], c[i + 1]));
    return Number(sum) / (1e6 * (loan.basis || 365));
  };

  const calc = (loan, now, opt = {}) => {
    const extra = opt.holidays || [], rs = loan.rs || '', pays = livePays(loan);
    const paid = pays.reduce((t, p) => t + (p.principal || 0), 0), balance = loan.principal - paid;
    const obs = [];
    // Gốc: tiền trả lấp kỳ đến hạn sớm nhất trước
    let cum = 0;
    for (const it of installments(loan)) {
      const from = cum; cum += it.amount;
      const left = Math.max(0, Math.min(it.amount, cum - paid));
      let settled = null;
      if (!left) { let t = 0; for (const p of pays) { t += p.principal || 0; if (t >= cum) { settled = p.date; break; } } }
      obs.push({ kind: 'g', key: 'g' + it.date, due: it.date, amount: it.amount, paid: it.amount - left, left, settled });
    }
    // Trả hết gốc trước hạn thì kỳ lãi cuối chốt vào ngày trả hết
    let end = loan.due;
    if (balance <= 0) { let t = 0; for (const p of pays) { t += p.principal || 0; if (t >= loan.principal) { if (p.date < end) end = p.date; break; } } }
    let a = loan.intFrom > loan.start ? loan.intFrom : loan.start;   // lãi trước ngày này đã trả xong
    for (const d of interestDates(loan)) {
      if (a >= end) break; if (d <= a) continue;
      const mine = pays.filter(p => p.interest && p.interest[a]);
      // Kỳ rơi vào ngày nghỉ, ngân hàng thu và chốt lãi vào ngày làm việc sau: "to" là ngày chốt thật, kỳ kế tiếp tính từ đó
      const to = mine.map(p => p.interest[a].to).find(t => t > d && t <= end && diff(d, t) <= 15);
      const b = to || (d < end ? d : end), est = Math.round(interest(loan, pays, a, b));
      const got = mine.reduce((t, p) => t + p.interest[a].amt, 0), full = mine.some(p => p.interest[a].full);
      const amount = full ? got : est, left = Math.max(0, amount - got);
      if (amount > 0 || got > 0 || full) obs.push({ kind: 'l', key: 'l' + a, start: a, due: b, amount, est, paid: got, left, settled: left ? null : mine.length ? mine[mine.length - 1].date : b });
      a = b; if (b === end) break;
    }
    const known = new Set(obs.filter(o => o.kind === 'l').map(o => o.start));
    const orphans = pays.flatMap(p => Object.keys(p.interest || {})).filter(k => !known.has(k));
    let days = 0, worst = null, maxLate = 0, lateClear = '', lateGroup = 1, overdue = 0;
    for (const o of obs) {
      o.safe = safeDate(o.due, extra);
      o.off = o.safe !== o.due ? offReason(o.due, extra) : '';
      o.inDays = diff(now, o.due); o.safeIn = diff(now, o.safe);
      o.days = o.left > 0 ? Math.max(0, diff(o.due, now)) : 0;
      o.late = o.left > 0 ? o.days : Math.max(0, diff(o.due, o.settled));
      if (o.days) overdue += o.left;
      if (o.days > days) { days = o.days; worst = o; }
      maxLate = Math.max(maxLate, o.late);
      if (o.late && groupOf(o.late, rs) >= 2 && !o.left) { lateGroup = Math.max(lateGroup, groupOf(o.late, rs)); if (o.settled > lateClear) lateClear = o.settled; }
    }
    obs.sort((x, y) => x.due < y.due ? -1 : x.due > y.due ? 1 : x.kind < y.kind ? -1 : 1);
    const open = obs.filter(o => o.left > 0), closed = balance <= 0 && !open.length;
    // Nhóm nợ: lấy mức cao nhất trong các căn cứ
    const short = loan.due <= addMonths(loan.start, 12);
    let group = groupOf(days, rs), why = days ? `quá hạn ${days} ngày` : rs ? 'nợ đã cơ cấu' : 'trong hạn', trial = null;
    if (lateClear) {
      const u = addMonths(lateClear, short ? 1 : 3);
      if (now < u || days) { trial = u; if (lateGroup > group) { group = lateGroup; why = days ? 'từng quá hạn, vẫn còn nợ quá hạn' : `đang theo dõi sau quá hạn, đến ${vn(u)}`; } }
    }
    const bg = +loan.bankGroup || 0;
    if (bg > group) { group = bg; why = 'theo thông báo của ngân hàng'; }
    if (closed) { group = 0; why = 'đã tất toán'; }
    // Ước tính phạt trên gốc quá hạn đến hôm nay
    let penalty = 0; const mult = (opt.penalty || 150) / 100;
    for (const o of obs) if (o.kind === 'g' && o.due < now) {
      const before = obs.filter(x => x.kind === 'g' && x.due <= o.due).reduce((t, x) => t + x.amount, 0);
      const balFn = s => { const p = pays.reduce((t, q) => t + (q.date <= s ? q.principal || 0 : 0), 0); return Math.max(0, Math.min(o.amount, before - p)); };
      penalty += o.due < loan.due ? interest(loan, pays, o.due, min(now, loan.due), balFn) * (mult - 1) + interest(loan, pays, max(loan.due, o.due), now, balFn) * mult : interest(loan, pays, o.due, now, balFn) * mult;
    }
    const jump = worst ? nextJump(worst.due, days, rs) : null;
    const carLeft = carDebt(loan), paidCars = new Set(Object.keys(carLeft).filter(k => carLeft[k] === 0));
    return { balance, paid, obs, open, closed, days, worst, overdue, group, why, trial, maxLate, short, orphans, end,
      penalty: Math.round(penalty), jump: jump && jump.group > group ? jump : null, carLeft, paidCars, pays, next: open[0] || null };
  };
  // Lãi chưa trả: tính đến hôm nay và đến hết hạn vay (giả định dư nợ không đổi). known = false khi chưa biết kỳ trả lãi
  const accrued = (loan, c, now) => {
    const paid = c.pays.flatMap(p => vals(p.interest)).reduce((t, x) => t + (x.amt || 0), 0), known = loan.intMode !== 'none';
    if (c.closed) return { now: 0, end: 0, paid, known: true };
    if (!known) {
      const a = loan.intFrom > loan.start ? loan.intFrom : loan.start, f = b => Math.max(0, Math.round(interest(loan, c.pays, a, b)) - paid);
      return { now: f(min(now, c.end)), end: f(c.end), paid, known, from: a };
    }
    let n = 0, e = 0, from = '';
    for (const o of c.obs) if (o.kind === 'l' && o.left > 0) {
      e += o.left; if (!from) from = o.start;
      if (o.due <= now) n += o.left; else if (o.start < now) n += Math.max(0, Math.round(interest(loan, c.pays, o.start, now)) - o.paid);
    }
    return { now: n, end: e, paid, known, from };
  };
  const min = (a, b) => a < b ? a : b, max = (a, b) => a > b ? a : b;
  const vn = s => s ? s.split('-').reverse().join('/') : '';

  // ---------- Dư nợ tại ngân hàng trước và sau khi giải ngân khế ước này ----------
  // Cùng ngày: tiền trả nợ tính trước, rồi đến các khế ước giải ngân theo thứ tự nhập
  const around = (loan, all) => {
    const ord = l => [l.start, l.created || '', l.code || '', l.id || ''].join('|'), me = ord(loan);
    const before = all.filter(l => l.bank === loan.bank && l.id !== loan.id && ord(l) < me)
      .reduce((t, l) => t + l.principal - livePays(l).reduce((s, p) => s + (p.date <= loan.start ? p.principal || 0 : 0), 0), 0);
    return { before, after: before + loan.principal };
  };
  const term = (a, b) => { for (let n = 1; n <= 480; n++) { const d = addMonths(a, n); if (d === b) return n + ' tháng'; if (d > b) break; } return diff(a, b) + ' ngày'; };
  const liveFees = loan => Object.entries(loan.fees || {}).filter(([, f]) => !f.removed).map(([id, f]) => ({ id, ...f })).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

  // Thông tin còn thiếu của khoản đang vay
  const gaps = loan => { const cs = liveCars(loan), n = cs.filter(c => !c.vin).length; return [...(!cs.length ? ['Chưa có số xe.'] : n ? [`Thiếu số xe của ${n} xe.`] : []), ...vals(loan.check).filter(Boolean)]; };

  // Dò trùng trên toàn bộ dữ liệu: số khế ước và số xe
  const dups = all => {
    const codes = {}, vins = {}, out = [], norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (const l of all) {
      (codes[norm(l.code)] ||= []).push(l);
      const debt = carDebt(l);
      for (const c of liveCars(l)) if (norm(c.vin)) (vins[norm(c.vin)] ||= []).push({ l, open: debt[c.id] !== 0 });
    }
    for (const k in codes) if (k && codes[k].length > 1) out.push({ kind: 'code', key: codes[k][0].code, loans: codes[k], hard: true });
    for (const k in vins) if (vins[k].length > 1) out.push({ kind: 'vin', key: k, loans: vins[k].map(x => x.l), hard: vins[k].filter(x => x.open).length > 1 });
    return out;
  };

  // ---------- Kiểm tra dữ liệu ----------
  const checkLoan = (L, all, id) => {
    const e = [];
    if (!L.code) e.push('Chưa nhập số khế ước.');
    if (!L.bank) e.push('Chưa chọn ngân hàng.');
    const nm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (L.code && all.some(x => x.id !== id && nm(x.code) === nm(L.code))) e.push(`Trùng khế ước: số ${L.code} đã có trong danh sách.`);
    if (!validDate(L.start)) e.push('Ngày giải ngân không hợp lệ.');
    if (!validDate(L.due)) e.push('Ngày đến hạn không hợp lệ.');
    if (validDate(L.start) && validDate(L.due)) { if (L.due <= L.start) e.push('Ngày đến hạn phải sau ngày giải ngân.'); if (L.due > addMonths(L.start, 480)) e.push('Thời hạn vay dài hơn 40 năm, kiểm tra lại năm.'); }
    if (!(Number.isSafeInteger(L.principal) && L.principal > 0)) e.push('Số tiền giải ngân phải lớn hơn 0.');
    if (!(L.rate >= 0 && L.rate <= 50)) e.push('Lãi suất phải từ 0 đến 50 %/năm.');
    if (L.intFrom && (!validDate(L.intFrom) || L.intFrom < L.start || L.intFrom >= L.due)) e.push('Ngày "lãi đã trả đến" phải nằm giữa ngày giải ngân và ngày đến hạn.');
    if (L.intMode !== 'end' && L.intMode !== 'none' && !(Number.isInteger(L.intDay) && L.intDay >= 1 && L.intDay <= 31)) e.push('Ngày trả lãi phải từ 1 đến 31.');
    const rf = new Set();
    for (const r of L.rates || []) { if (!validDate(r.from) || r.from <= L.start || r.from >= L.due) e.push('Ngày đổi lãi suất phải nằm giữa ngày giải ngân và ngày đến hạn.'); if (!(r.rate >= 0 && r.rate <= 50)) e.push('Lãi suất điều chỉnh không hợp lệ.'); if (rf.has(r.from)) e.push('Có hai lãi suất cùng một ngày áp dụng.'); rf.add(r.from); }
    if (L.mode === 'schedule') {
      const s = L.schedule || [];
      if (!s.length) e.push('Chưa có lịch trả gốc.');
      else {
        if (s.some(x => !validDate(x.date) || x.date <= L.start || !(x.amount > 0))) e.push('Lịch trả gốc có dòng thiếu ngày, sai ngày hoặc thiếu số tiền.');
        if (new Set(s.map(x => x.date)).size !== s.length) e.push('Lịch trả gốc có hai kỳ trùng ngày.');
        const t = s.reduce((a, x) => a + (x.amount || 0), 0); if (t !== L.principal) e.push(`Tổng lịch trả gốc lệch ${fmt(Math.abs(t - L.principal))} đ so với số tiền giải ngân.`);
        const last = s.map(x => x.date).sort().pop(); if (last !== L.due) e.push(`Kỳ trả gốc cuối (${vn(last)}) phải trùng ngày đến hạn (${vn(L.due)}).`);
      }
    }
    const cars = liveCars(L), seen = new Set();
    if (!cars.length) e.push('Khế ước phải có ít nhất một số xe.');
    for (const f of liveFees(L)) if (!validDate(f.date) || !(f.amount > 0)) e.push('Có khoản phí thiếu ngày hoặc số tiền.');
    for (const c of cars) {
      const v = (c.vin || '').toUpperCase();
      if (!v) e.push('Có xe chưa nhập số xe.');
      else if (seen.has(v)) e.push(`Trùng xe: ${v} bị nhập hai lần trong khế ước này.`); seen.add(v);
      for (const x of all) if (v && x.id !== id) { const debt = carDebt(x); if (liveCars(x).some(y => (y.vin || '').toUpperCase() === v && debt[y.id] !== 0)) e.push(`Trùng xe: ${v} đang thế chấp ở khế ước ${x.code}.`); }
    }
    if (cars.length) { const t = cars.reduce((a, c) => a + (c.amount || 0), 0), un = cars.filter(c => !(c.amount > 0)).length; if (un ? L.principal - t < un : t !== L.principal) e.push(`Tổng tiền vay các xe là ${fmt(t)} đ, lệch ${fmt(Math.abs(t - L.principal))} đ so với số tiền giải ngân.`); }
    return [...new Set(e)];
  };
  const checkPay = (loan, p, now) => {
    const e = [], c = calc(loan, now), int = vals(p.interest).reduce((t, x) => t + x.amt, 0);
    if (!validDate(p.date)) return ['Ngày trả không hợp lệ.'];
    if (p.date > now) e.push('Ngày trả nằm trong tương lai. Chỉ ghi khi ngân hàng đã thu tiền.');
    if (p.date < loan.start) e.push('Ngày trả trước ngày giải ngân.');
    if (p.principal > c.balance) e.push(`Gốc trả vượt dư nợ còn lại ${fmt(c.balance)} đ.`);
    if (!(p.principal >= 0) || vals(p.interest).some(x => !(x.amt >= 0))) e.push('Số tiền không hợp lệ.');
    if (!p.principal && !int && !p.penalty) e.push('Chưa nhập số tiền nào.');
    if (!e.length) { const after = calc({ ...loan, payments: { ...loan.payments, _new: { ...p, at: '~' } } }, now); if (after.orphans.length) e.push('Ngày trả hết gốc trước một kỳ lãi đã ghi. Kiểm tra lại ngày trả.'); }
    return e;
  };
  const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return { num, str, diff, add, dow, addMonths, validDate, today, lunar, holidays, offReason, safeDate, groupOf, nextJump, calc, interest, accrued, interestDates, installments, livePays, liveCars, splitCars, carDebt, liveFees, around, term, gaps, dups, checkLoan, checkPay, rateAt, fmt, vn };
})();
