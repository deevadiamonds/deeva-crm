/* Deeva CRM — sales tracker (manager enters every sale; owner and manager see the dashboard). Loaded before app.js. */
window.CRM_SALES = function(c){
'use strict';
const {B, S, $, esc, inr, pl, fmtS, isoPlus, toast, fail, isOwner, isBoss, staff, render, modal, download} = c;
const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const CATS = ['Ladies ring','Gents ring','Earrings','Studs','Bracelet','Mangalsutra','Pendant','Nose pin','Necklace','Chain','Other'];
const TYPES = {stock: 'Ready stock', mto: 'Made to order', custom: 'Customised'};
const KTS = ['9KT','14KT','18KT','22KT','925 Silver','Platinum'];
const COLORS = ['Yellow','Rose','White','Dual tone'];
const SHAPES = ['Round','Oval','Pear','Emerald','Princess','Cushion','Marquise','Heart','Radiant','Mixed','Other'];
const MODES = ['UPI','Cash','Card','Bank transfer','Cheque','Old gold exchange'];
const SRCS = {lead: 'Lead (advertisement or enquiry)', walkin: 'Walk-in', visit: 'Direct store visit', own: "Executive's own contact", ref: 'Other reference', owner: "Owner's reference (no incentive)"};
const EXCATS = ['Rent','Salary','Advertising','Marketing','Printing','Electricity','Logistics and shipping','Packaging','Tea, coffee and miscellaneous','Other'];
const RATE = 200, MRATE = 100;      /* incentive in rupees per carat: the seller, and the manager on a sales executive's sale */
const FKEYS = {src: 'Client came from', exec: 'Executive', cat: 'Category', type: 'Sale type', kt: 'Gold', shape: 'Diamond shape', city: 'City'};

function reset(){ S.exp = []; S.incPaid = {}; S.sales = []; S.targets = {}; S.costs = {}; S.sm = isoPlus(0).slice(0, 7); S.tp = 'm'; S.buy = 'repeat'; S.sf = {src:'', exec:'', cat:'', type:'', kt:'', shape:'', city:''}; }
reset();
let busy = false;
const num = v => Number(v) || 0;
const r2 = n => Math.round(n * 100) / 100;
const ct = n => r2(n).toLocaleString('en-IN') + ' ct';
const pays = s => Object.entries(s.pay || {}).map(([k, v]) => Object.assign({k}, v)).sort((a, b) => a.day < b.day ? -1 : 1);
const recd = s => pays(s).reduce((t, p) => t + num(p.amt), 0);
const returned = s => s.ret && s.ret.kind === 'return';
const bal = s => returned(s) ? 0 : Math.max(0, num(s.net) - recd(s));
const shift = (ym, d) => { let [y, m] = ym.split('-').map(Number); m += d; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };
const ymName = ym => { const [y, m] = ym.split('-').map(Number); return MON[m - 1] + ' ' + y; };
const daysIn = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const match = s => Object.keys(S.sf).every(k => !S.sf[k] || String(s[k] || '') === S.sf[k]);
const agg = a => ({amt: a.reduce((t, s) => t + num(s.net), 0), ct: a.reduce((t, s) => t + num(s.dWt), 0), g: a.reduce((t, s) => t + num(s.gWt), 0), pcs: a.reduce((t, s) => t + (num(s.qty) || 1), 0), n: a.length});
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const elig = s => !returned(s) && !s.exch && !!s.src && s.src !== 'owner';
function incOf(uid, list){
  const own = list.filter(s => elig(s) && s.exec === uid).reduce((t, s) => t + num(s.dWt), 0), team = list.filter(s => elig(s) && s.mgr === uid && s.exec !== uid).reduce((t, s) => t + num(s.dWt), 0);
  return {own, team, amt: Math.round(own * RATE + team * MRATE)};
}
/* target periods: month, and quarter / half year / year of the financial year (April to March) */
function period(tp, ym){
  const [y, m] = ym.split('-').map(Number), fy = m >= 4 ? y : y - 1, k = (m + 8) % 12, p2 = n => String(n).padStart(2, '0');
  const span = (k0, len) => { const a = new Date(fy, 3 + k0, 1), b = new Date(fy, 3 + k0 + len, 0); return {from: a.getFullYear() + '-' + p2(a.getMonth() + 1) + '-01', to: b.getFullYear() + '-' + p2(b.getMonth() + 1) + '-' + p2(b.getDate()), lab: MON[a.getMonth()].slice(0, 3) + ' to ' + MON[b.getMonth()].slice(0, 3) + ' ' + b.getFullYear()}; };
  const fyl = fy + '-' + String(fy + 1).slice(2);
  if (tp === 'q') { const q = Math.floor(k / 3); return Object.assign({id: 'FY' + fy + '-Q' + (q + 1), name: 'Quarter ' + (q + 1) + ' of ' + fyl}, span(q * 3, 3)); }
  if (tp === 'h') { const h = Math.floor(k / 6); return Object.assign({id: 'FY' + fy + '-H' + (h + 1), name: (h ? 'Second' : 'First') + ' half of ' + fyl}, span(h * 6, 6)); }
  if (tp === 'y') return Object.assign({id: 'FY' + fy, name: 'Year ' + fyl}, span(0, 12));
  return {id: ym, name: ymName(ym), from: ym + '-01', to: ym + '-' + p2(daysIn(ym)), lab: ''};
}
const inPer = (s, pr) => !returned(s) && s.day >= pr.from && s.day <= pr.to;
function left(pr){ const t = isoPlus(0); if (t > pr.to) return 0; const a = t < pr.from ? pr.from : t; return Math.round((new Date(pr.to + 'T00:00') - new Date(a + 'T00:00')) / 864e5) + 1; }
function track(a, t, pr){       /* a = done {amt, ct}, t = target {amt, ct} */
  const dl = left(pr), wk = Math.max(1, dl / 7), parts = [], need = [];
  if (t.ct) { const r = Math.max(0, t.ct - a.ct); parts.push(ct(r)); if (r && dl) need.push(ct(r / wk)); }
  if (t.amt) { const r = Math.max(0, t.amt - a.amt); parts.push(inr(r)); if (r && dl) need.push(inr(Math.round(r / wk))); }
  const p = t.ct ? pct(a.ct, t.ct) : t.amt ? pct(a.amt, t.amt) : null;
  return {p, rem: parts.join(' · '), need: need.join(' · '), dl};
}
function groupBy(a, key, label){
  const m = {}; a.forEach(s => { const k = String(s[key] || 'Not entered'); (m[k] = m[k] || []).push(s); });
  return Object.entries(m).map(([k, v]) => Object.assign({label: label ? label(k) : k}, agg(v))).sort((x, y) => y.amt - x.amt);
}
function tbl(title, rows, total){
  return `<div><h3>${title}</h3><div class="tbl"><table><thead><tr><th>${title.split(':')[0]}</th><th class="n">Sales</th><th class="n">Carats</th><th class="n">Gold g</th><th class="n">Pieces</th><th class="n">Share</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${esc(r.label)}</td><td class="n">${inr(r.amt)}</td><td class="n">${r2(r.ct)}</td><td class="n">${r2(r.g)}</td><td class="n">${r.pcs}</td><td class="n">${pct(r.amt, total)}%</td></tr>`).join('') || '<tr><td colspan="6">No sales in this selection.</td></tr>'}
  </tbody></table></div></div>`;
}
const tgt = ym => S.targets[ym] || {};
const tgtOf = (ym, uid) => ((tgt(ym).by || {})[uid]) || {};
const execName = uid => { const u = S.users.find(x => x.uid === uid); return u ? u.name : ''; };

/* ---------- dashboard ---------- */
function view(){
  const ym = S.sm, all = S.sales.filter(match), Mall = all.filter(s => s.ym === ym), M = Mall.filter(s => !returned(s)), P = all.filter(s => s.ym === shift(ym, -1) && !returned(s));
  const MU = S.sales.filter(s => s.ym === ym);
  const A = agg(M), AP = agg(P);
  const rec = all.reduce((t, s) => t + pays(s).filter(p => (p.day || '').startsWith(ym)).reduce((x, p) => x + num(p.amt), 0), 0);
  const modeRows = MODES.map(md => ({md, amt: all.reduce((t, s) => t + pays(s).filter(p => p.mode === md && (p.day || '').startsWith(ym)).reduce((x, p) => x + num(p.amt), 0), 0)})).filter(r => r.amt);
  const outstanding = all.reduce((t, s) => t + bal(s), 0);
  const rets = all.filter(s => s.ret && (s.ret.day || '').startsWith(ym)), retAmt = rets.reduce((t, s) => t + num(s.ret.amt), 0);
  const pendDel = all.filter(s => !s.delivered && !returned(s)).sort((x, y) => (x.edd || '9') < (y.edd || '9') ? -1 : 1);
  const book = M.filter(s => s.type !== 'stock');
  const today = isoPlus(0), cur = ym === today.slice(0, 7), N = daysIn(ym), d = cur ? Number(today.slice(8)) : N;
  const T = tgt(ym).store || {};
  const filtered = Object.values(S.sf).some(Boolean);
  const opt = (k, vals, lab) => `<select data-sf="${k}" aria-label="${FKEYS[k]}"><option value="">${FKEYS[k]}: all</option>${vals.map(v => `<option value="${esc(v)}" ${S.sf[k] === v ? 'selected' : ''}>${esc(lab ? lab(v) : v)}</option>`).join('')}</select>`;
  const uniq = k => [...new Set(S.sales.map(s => s[k]).filter(Boolean))].sort();
  const cost = isOwner() ? M.filter(s => S.costs[s.id] != null) : [];
  const profit = cost.reduce((t, s) => t + num(s.net) - num(S.costs[s.id]), 0);
  const execRows = staff().map(u => { const a = agg(M.filter(s => s.exec === u.uid)), p = agg(P.filter(s => s.exec === u.uid)), t = tgtOf(ym, u.uid); return {u, a, p, t}; });
  return `<h2>Sales</h2><p class="sub">The manager enters every sale and decides which executive it belongs to. Figures follow the month and the filters chosen. A returned sale is not counted in sales, targets or incentive.</p>
  <div class="filters"><button class="btn sm" data-act="s-prev" aria-label="Previous month">‹</button><b style="min-width:150px;text-align:center">${ymName(ym)}</b><button class="btn sm" data-act="s-next" aria-label="Next month">›</button>
    <button class="btn gold" data-act="s-new">+ New sale</button>${isOwner() ? `<button class="btn sm" data-act="s-dl">Download this month</button>` : ''}</div>
  <div class="filters">${opt('src', Object.keys(SRCS), k => SRCS[k].replace(' (no incentive)', ''))}${opt('exec', staff().map(u => u.uid), execName)}${opt('cat', CATS)}${opt('type', Object.keys(TYPES), k => TYPES[k])}${opt('kt', KTS)}${opt('shape', SHAPES)}${opt('city', uniq('city'))}${filtered ? `<button class="btn sm" data-act="s-clear">Clear filters</button>` : ''}</div>
  <div class="kpis">
    <div class="kpi ok"><b>${inr(A.amt)}</b><span>Sales (${pl(A.n, 'bill')}, ${pl(A.pcs, 'piece')})</span></div>
    <div class="kpi"><b>${ct(A.ct)}</b><span>Diamond weight sold</span></div>
    <div class="kpi"><b>${r2(A.g)} g</b><span>Gold weight sold</span></div>
    <div class="kpi ok"><b>${inr(rec)}</b><span>Money received this month</span></div>
    <div class="kpi ${outstanding ? 'bad' : ''}"><b>${inr(outstanding)}</b><span>Balance still to collect (all months)</span></div>
    <div class="kpi"><b>${inr(agg(book).amt)}</b><span>Bookings: made to order and customised (${book.length})</span></div>
    <div class="kpi ${rets.length ? 'bad' : ''}"><b>${inr(retAmt)}</b><span>Sales returns this month (${rets.length})</span></div>
    ${isOwner() ? `<div class="kpi"><b>${cost.length ? inr(profit) : 'Not entered'}</b><span>Gross profit (cost entered on ${cost.length} of ${A.n} bills)</span></div>` : ''}
  </div>
  ${isOwner() ? pnl(M, cost, profit, ym) : ''}
  <div class="box"><b>${cur ? 'Run rate' : 'Month closed'}</b>: ${cur ? `day ${d} of ${N}. So far ${ct(A.ct)} and ${inr(A.amt)}. At the same pace the month ends at about <b>${ct(A.ct / d * N)}</b> and <b>${inr(Math.round(A.amt / d * N))}</b>.` : `${ct(A.ct)} and ${inr(A.amt)} in ${N} days.`}
    ${T.amt || T.ct ? `<br>Store target: ${T.amt ? `${inr(T.amt)} (${pct(A.amt, T.amt)}% done${cur ? `, heading for ${pct(A.amt / d * N, T.amt)}%` : ''})` : ''}${T.amt && T.ct ? ' · ' : ''}${T.ct ? `${ct(T.ct)} (${pct(A.ct, T.ct)}% done${cur ? `, heading for ${pct(A.ct / d * N, T.ct)}%` : ''})` : ''}.` : '<br>No store target set for this month yet.'}
    <br><span class="meta">Last month (${ymName(shift(ym, -1))}): ${inr(AP.amt)} · ${ct(AP.ct)} · ${pl(AP.n, 'bill')}.</span></div>
  <h3>Executive performance: this month against last month and target</h3>
  <div class="tbl"><table><thead><tr><th>Executive</th><th class="n">Sales</th><th class="n">Carats</th><th class="n">Pieces</th><th class="n">Last month</th><th class="n">Change</th><th class="n">Target</th><th class="n">Done</th></tr></thead><tbody>
  ${execRows.map(r => `<tr><td><b>${esc(r.u.name)}</b></td><td class="n">${inr(r.a.amt)}</td><td class="n">${r2(r.a.ct)}</td><td class="n">${r.a.pcs}</td><td class="n">${inr(r.p.amt)}</td><td class="n">${r.p.amt ? (r.a.amt >= r.p.amt ? '+' : '') + pct(r.a.amt - r.p.amt, r.p.amt) + '%' : '-'}</td><td class="n">${r.t.amt ? inr(r.t.amt) : r.t.ct ? ct(r.t.ct) : '-'}</td><td class="n">${r.t.amt ? `<span class="chip ${pct(r.a.amt, r.t.amt) >= 100 ? 'ok' : 'warn'}">${pct(r.a.amt, r.t.amt)}%</span>` : r.t.ct ? `<span class="chip ${pct(r.a.ct, r.t.ct) >= 100 ? 'ok' : 'warn'}">${pct(r.a.ct, r.t.ct)}%</span>` : '-'}</td></tr>`).join('') || '<tr><td colspan="8">No team members yet.</td></tr>'}
  </tbody></table></div>
  <div class="grid2">${tbl('Category', groupBy(M, 'cat'), A.amt)}${tbl('Sale type', groupBy(M, 'type', k => TYPES[k] || k), A.amt)}</div>
  <div class="grid2">${tbl('Gold', groupBy(M, 'kt'), A.amt)}${tbl('Diamond shape', groupBy(M, 'shape'), A.amt)}</div>
  <div class="grid2">${tbl('City', groupBy(M, 'city'), A.amt)}${tbl('Client came from', groupBy(M, 'src', k => (SRCS[k] || k).replace(' (no incentive)', '')), A.amt)}</div>
  <div class="grid2">${incCard(MU, ym)}
    <div><h3>Money received this month, by mode</h3><div class="tbl"><table><thead><tr><th>Mode</th><th class="n">Received</th><th class="n">Share</th></tr></thead><tbody>
    ${modeRows.map(r => `<tr><td>${r.md}</td><td class="n">${inr(r.amt)}</td><td class="n">${pct(r.amt, rec)}%</td></tr>`).join('') || '<tr><td colspan="3">Nothing received yet.</td></tr>'}</tbody></table></div></div></div>
  <h3>Orders still to deliver (${pendDel.length})</h3>${reg(pendDel, 'Everything has been delivered.', true)}
  <h3>Sales returns in ${ymName(ym)} (${rets.length})</h3>
  <div class="tbl"><table><thead><tr><th>Customer</th><th>Item</th><th>Executive</th><th>Returned on</th><th class="n">Refund</th><th>Reason</th><th></th></tr></thead><tbody>
  ${rets.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.cat)}</td><td>${esc(s.execName)}</td><td>${fmtS(s.ret.day)}</td><td class="n">${inr(s.ret.amt)}</td><td>${esc(s.ret.kind === 'exchange' ? 'Exchange. ' : '')}${esc(s.ret.reason)}</td><td><button class="btn sm" data-act="s-open" data-id="${s.id}">Open</button></td></tr>`).join('') || '<tr><td colspan="7">No returns this month.</td></tr>'}</tbody></table></div>
  <h3>Sales register: ${ymName(ym)} (${Mall.length})</h3>${reg(Mall.slice().sort((x, y) => x.day < y.day ? 1 : -1), 'No sales entered for this month yet. Use "+ New sale".')}
  ${targetsCard(ym)}${buyers()}`;
}
function reg(a, empty, showEdd){
  return `<div class="tbl"><table><thead><tr><th>Date</th><th>Bill</th><th>Customer</th><th>Item</th><th>Executive</th><th class="n">Carats</th><th class="n">Amount</th><th class="n">Balance</th><th>${showEdd ? 'Delivery due' : 'Status'}</th><th></th></tr></thead><tbody>
  ${a.map(s => `<tr><td>${fmtS(s.day)}</td><td>${esc(s.no)}</td><td><b>${esc(s.name)}</b><br><span class="meta">${esc(s.city || '')}</span></td><td>${esc(s.cat)}<br><span class="meta">${esc(TYPES[s.type] || '')} · ${esc(s.kt || '')}${s.exch ? ' · Exchange sale' : ''}</span></td><td>${esc(s.execName)}</td><td class="n">${r2(num(s.dWt))}</td><td class="n">${inr(s.net)}</td><td class="n">${bal(s) ? `<span class="chip bad">${inr(bal(s))}</span>` : 'Paid'}</td>
  <td>${showEdd ? (s.edd ? fmtS(s.edd) + (s.edd < isoPlus(0) ? ' <span class="chip bad">late</span>' : '') : 'No date') : s.ret ? `<span class="chip bad">${s.ret.kind === 'exchange' ? 'Exchanged' : 'Returned'}</span>` : s.delivered ? '<span class="chip ok">Delivered</span>' : '<span class="chip warn">To deliver</span>'}</td>
  <td><button class="btn sm" data-act="s-open" data-id="${s.id}">Open</button></td></tr>`).join('') || `<tr><td colspan="10">${empty}</td></tr>`}
  </tbody></table></div>`;
}
function pnl(M, cost, profit, ym){
  const cs = cost.reduce((t, s) => t + num(s.net), 0), ex = S.exp.filter(e => e.ym === ym && !isIn(e)).reduce((t, e) => t + num(e.amt), 0), miss = M.length - cost.length;
  return `<div class="box"><b>Profit for ${ymName(ym)} (only the owner sees this)</b><br>Sales with purchase cost entered: ${inr(cs)} · Purchase cost: ${inr(cs - profit)} · <b>Gross profit: ${sg(profit)}</b>${cs ? ' (margin ' + pct(profit, cs) + '%)' : ''}
  <br>Store expenses: ${inr(ex)} · <b>Net after expenses: ${sg(profit - ex)}</b>
  <br><span class="meta">${miss ? 'Purchase cost is missing on ' + pl(miss, 'bill') + ', so the profit is not complete yet. ' : ''}Incentive is not deducted here unless it is entered as an expense.${Object.values(S.sf).some(Boolean) ? ' Sales follow the filters; expenses are for the whole store.' : ''}</span></div>`;
}
const sg = n => (n < 0 ? '-' : '') + inr(Math.abs(n));
const isIn = e => e.kind === 'in', fromPetty = e => !isIn(e) && e.from !== 'direct';
function expView(){
  const ym = S.sm, all = S.exp.slice().sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at || 0) - (b.at || 0));
  let run = 0; const bal = {}; all.forEach(e => { if (isIn(e)) run += num(e.amt); else if (fromPetty(e)) run -= num(e.amt); bal[e.id] = run; });
  const L = all.filter(e => e.ym === ym).reverse(), out = L.filter(e => !isIn(e)), tot = out.reduce((t, e) => t + num(e.amt), 0), rec = L.filter(isIn).reduce((t, e) => t + num(e.amt), 0), pet = out.filter(fromPetty).reduce((t, e) => t + num(e.amt), 0);
  const cats = EXCATS.map(c2 => ({c: c2, amt: out.filter(e => e.cat === c2).reduce((t, e) => t + num(e.amt), 0)})).filter(r => r.amt);
  return `<h2>Expenses and petty cash</h2><p class="sub">The manager enters the petty cash he receives and every cost of running the store. The balance shows how much petty cash should be in hand. Only the owner can delete an entry.</p>
  <div class="filters"><button class="btn sm" data-act="s-prev" aria-label="Previous month">‹</button><b style="min-width:150px;text-align:center">${ymName(ym)}</b><button class="btn sm" data-act="s-next" aria-label="Next month">›</button>${isOwner() ? `<button class="btn sm" data-act="s-exdl">Download this month</button>` : ''}</div>
  <div class="box"><b>Add an entry</b><div class="filters" style="margin:8px 0 0"><select id="ex-kind" aria-label="Type of entry"><option value="petty">Expense paid from petty cash</option><option value="direct">Expense paid by the owner or bank</option><option value="in">Petty cash received</option></select><input id="ex-day" type="date" value="${isoPlus(0)}" aria-label="Date"><select id="ex-cat" aria-label="Category">${EXCATS.map(c2 => `<option>${c2}</option>`).join('')}</select><input id="ex-amt" type="number" min="0" placeholder="Amount (₹)" style="width:130px" aria-label="Amount"><input id="ex-note" placeholder="Paid to / received from / details" autocomplete="off" aria-label="Details" style="flex:1;min-width:160px"><button class="btn gold" data-act="s-exadd">Add entry</button></div></div>
  <div class="kpis"><div class="kpi ${run < 0 ? 'bad' : 'ok'}"><b>${sg(run)}</b><span>Petty cash in hand now</span></div><div class="kpi"><b>${inr(rec)}</b><span>Petty cash received in ${ymName(ym)}</span></div><div class="kpi"><b>${inr(pet)}</b><span>Spent from petty cash</span></div><div class="kpi bad"><b>${inr(tot)}</b><span>All expenses in ${ymName(ym)}</span></div>${cats.map(r => `<div class="kpi"><b>${inr(r.amt)}</b><span>${r.c} (${pct(r.amt, tot)}%)</span></div>`).join('')}</div>
  <h3>Ledger: ${ymName(ym)}</h3>
  <div class="tbl"><table><thead><tr><th>Date</th><th>Entry</th><th>Details</th><th class="n">Received</th><th class="n">Spent</th><th class="n">Petty cash balance</th><th>Entered by</th>${isOwner() ? '<th></th>' : ''}</tr></thead><tbody>
  ${L.map(e => `<tr><td>${fmtS(e.day)}</td><td>${isIn(e) ? '<span class="chip ok">Petty cash received</span>' : esc(e.cat) + (fromPetty(e) ? '' : ' <span class="chip plain">Owner / bank</span>')}</td><td>${esc(e.note || '')}</td><td class="n">${isIn(e) ? inr(e.amt) : ''}</td><td class="n">${isIn(e) ? '' : inr(e.amt)}</td><td class="n">${fromPetty(e) || isIn(e) ? sg(bal[e.id]) : ''}</td><td>${esc(e.byName || '')}</td>${isOwner() ? `<td><button class="btn sm" data-act="s-exdel" data-id="${e.id}">Delete</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="8">No entries for this month yet.</td></tr>`}
  </tbody></table></div>`;
}
const paidOf = (ym, uid) => S.incPaid[ym + '_' + uid];
function incStatus(ym, uid, amt){ const p = paidOf(ym, uid); if (!p) return amt ? '<span class="chip warn">To be paid</span>' : '-'; return `<span class="chip ok">Paid ${inr(p.amt)} on ${fmtS(p.day)}</span>` + (amt > p.amt ? ` <span class="chip warn">${inr(amt - p.amt)} more to be paid</span>` : amt < p.amt ? ` <span class="chip bad">${inr(p.amt - amt)} paid extra</span>` : ''); }
function incCard(L, ym){
  const rows = staff().map(u => ({u, i: incOf(u.uid, L)})), tot = rows.reduce((t, r) => t + r.i.amt, 0);
  return `<div><h3>Incentive for ${ymName(ym)}</h3><div class="tbl"><table><thead><tr><th>Person</th><th class="n">Own carats</th><th class="n">Team carats</th><th class="n">Incentive</th><th>Status</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td><b>${esc(r.u.name)}</b></td><td class="n">${r2(r.i.own)}</td><td class="n">${r.u.role === 'manager' ? r2(r.i.team) : '-'}</td><td class="n"><b>${inr(r.i.amt)}</b></td><td>${incStatus(ym, r.u.uid, r.i.amt)}${isOwner() ? (paidOf(ym, r.u.uid) ? ` <button class="btn sm" data-act="s-incundo" data-id="${r.u.uid}">Undo</button>` : r.i.amt ? ` <button class="btn sm gold" data-act="s-incpay" data-id="${r.u.uid}" data-v="${r.i.amt}">Mark as paid</button>` : '') : ''}</td></tr>`).join('') || '<tr><td colspan="4">No team members yet.</td></tr>'}
  <tr><td>Total</td><td></td><td></td><td class="n"><b>${inr(tot)}</b></td><td></td></tr></tbody></table></div>
  <p class="hint">${inr(RATE)} per carat to the person who made the sale; ${inr(MRATE)} per carat more to the manager on a sales executive's sale. Only a new sale earns incentive: owner's reference, exchange sales and returned (bought back) sales earn none. Only the owner marks an incentive as paid. Not affected by the filters.</p></div>`;
}
function targetsCard(ym){
  const pr = period(S.tp, ym), T = S.targets[pr.id] || {}, st = T.store || {}, L = S.sales.filter(s => inPer(s, pr)), dl = left(pr);
  const inp = (id, val, on) => `<input id="${id}" type="number" min="0" value="${val || ''}" ${on ? '' : 'disabled'} aria-label="Target" style="width:104px;background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:5px 8px">`;
  const row = (label, key, t, a, on) => { const k = track(a, t, pr); return `<tr><td>${label}</td><td>${inp('tg-' + key + '-ct', t.ct, on)}</td><td>${inp('tg-' + key + '-amt', t.amt, on)}</td><td class="n">${ct(a.ct)}<br><span class="meta">${inr(a.amt)}</span></td><td class="n">${k.p == null ? '-' : k.rem}</td><td class="n">${k.p == null ? '-' : `<span class="chip ${k.p >= 100 ? 'ok' : 'warn'}">${k.p}%</span>`}</td><td class="n">${k.p == null ? '-' : k.p >= 100 ? 'Target met' : k.need || 'Period over'}</td></tr>`; };
  const by = T.by || {}, sumCt = staff().reduce((t, u) => t + num((by[u.uid] || {}).ct), 0);
  return `<h3>Targets and progress</h3>
  <p class="sub">The owner sets the store target. The manager divides it: how much he will sell himself and how much each sales executive will sell. Any target can be changed later. Quarters and years follow the financial year (April to March).</p>
  <div class="filters"><select id="sTp" aria-label="Target period">${[['m', 'Monthly'], ['q', 'Quarterly'], ['h', 'Half yearly'], ['y', 'Yearly']].map(([k, t]) => `<option value="${k}" ${S.tp === k ? 'selected' : ''}>${t}</option>`).join('')}</select><b>${pr.name}</b>${pr.lab ? `<span class="meta">${pr.lab}</span>` : ''}<span class="meta">${dl ? pl(dl, 'day') + ' left' : 'Period over'}</span></div>
  <div class="tbl"><table><thead><tr><th>For</th><th>Carat target</th><th>Sales target (₹)</th><th class="n">Done</th><th class="n">Still to do</th><th class="n">Done %</th><th class="n">Needed per week</th></tr></thead><tbody>
  ${row('<b>Whole store</b>', 'store', st, agg(L), isOwner())}
  ${staff().map(u => row(esc(u.name) + ` <span class="meta">${u.role === 'manager' ? 'Manager' : 'Sales'}</span>`, u.uid, by[u.uid] || {}, agg(L.filter(s => s.exec === u.uid)), true)).join('')}
  </tbody></table></div>
  ${st.ct ? `<p class="hint">Individual carat targets add up to ${ct(sumCt)} against the store target of ${ct(st.ct)}${sumCt < st.ct ? ': ' + ct(st.ct - sumCt) + ' not yet given to anyone' : ''}.</p>` : ''}
  <div style="margin-top:8px"><button class="btn gold" data-act="s-tgt">Save targets</button></div>`;
}
function buyerList(){
  const m = {}; S.sales.filter(s => !returned(s)).forEach(s => { const k = s.mobile || ('n:' + String(s.name).toLowerCase()); (m[k] = m[k] || []).push(s); });
  return Object.values(m).map(a => { a.sort((x, y) => x.day < y.day ? 1 : -1); return {name: a[0].name, mobile: a[0].mobile, city: a[0].city, n: a.length, amt: a.reduce((t, s) => t + num(s.net), 0), ct: a.reduce((t, s) => t + num(s.dWt), 0), last: a[0].day, a}; });
}
function buyers(){
  const all = buyerList(), rp = all.filter(b => b.n > 1), on = all.filter(b => b.n === 1), L = (S.buy === 'repeat' ? rp : on).sort((x, y) => y.n - x.n || y.amt - x.amt);
  return `<h3>Buyers: repeat and one-time</h3>
  <div class="filters"><select id="sBuy" aria-label="Buyers"><option value="repeat" ${S.buy === 'repeat' ? 'selected' : ''}>Repeat buyers (${rp.length})</option><option value="once" ${S.buy === 'once' ? 'selected' : ''}>One-time buyers (${on.length})</option></select>${isOwner() ? `<button class="btn sm" data-act="s-buydl">Download this list</button>` : ''}<span class="meta">All months. A customer is matched by mobile number.</span></div>
  <div class="tbl"><table><thead><tr><th>Customer</th><th>City</th><th class="n">Purchases</th><th class="n">Total</th><th class="n">Carats</th><th>Last purchase</th><th>History</th></tr></thead><tbody>
  ${L.slice(0, 300).map(b => `<tr><td><b>${esc(b.name)}</b><br><span class="meta">${esc(b.mobile || '')}</span></td><td>${esc(b.city || '')}</td><td class="n">${b.n}</td><td class="n">${inr(b.amt)}</td><td class="n">${r2(b.ct)}</td><td>${fmtS(b.last)}</td><td>${b.a.map(s => `${fmtS(s.day)} · ${esc(s.cat)} · ${inr(s.net)}`).join('<br>')}</td></tr>`).join('') || `<tr><td colspan="7">${S.buy === 'repeat' ? 'No customer has bought a second time yet.' : 'No one-time buyers.'}</td></tr>`}
  </tbody></table></div>`;
}

/* for "My report" and the owner's report of one person */
function mine(u){
  const ym = isoPlus(0).slice(0, 7), mineS = S.sales.filter(s => s.exec === u.uid && !returned(s)), a = agg(mineS.filter(s => s.ym === ym)), p = agg(mineS.filter(s => s.ym === shift(ym, -1))), inc = incOf(u.uid, S.sales.filter(s => s.ym === ym));
  const rows = [['m', 'This month'], ['q', 'This quarter'], ['h', 'This half year'], ['y', 'This year']].map(([tp, lab]) => { const pr = period(tp, ym), t = ((S.targets[pr.id] || {}).by || {})[u.uid] || {}, d = agg(mineS.filter(s => inPer(s, pr))), k = track(d, t, pr);
    return `<tr><td><b>${lab}</b><br><span class="meta">${pr.name}</span></td><td class="n">${t.ct ? ct(t.ct) : ''}${t.ct && t.amt ? '<br>' : ''}${t.amt ? inr(t.amt) : ''}${k.p == null ? 'Not set' : ''}</td><td class="n">${ct(d.ct)}<br><span class="meta">${inr(d.amt)}</span></td><td class="n">${k.p == null ? '-' : k.rem}</td><td class="n">${k.p == null ? '-' : `<span class="chip ${k.p >= 100 ? 'ok' : 'warn'}">${k.p}%</span>`}</td><td class="n">${k.p == null ? '-' : k.p >= 100 ? 'Target met' : k.need}</td></tr>`; }).join('');
  return `<h3>Sales in ${ymName(ym)}</h3><div class="kpis">
    <div class="kpi ok"><b>${inr(a.amt)}</b><span>Sales this month (${pl(a.pcs, 'piece')})</span></div>
    <div class="kpi"><b>${ct(a.ct)}</b><span>Diamond weight this month</span></div>
    <div class="kpi"><b>${inr(p.amt)}</b><span>Last month (${ct(p.ct)})</span></div>
    <div class="kpi ok"><b>${inr(inc.amt)}</b><span>Incentive this month (${ct(inc.own)} own${u.role === 'manager' ? ', ' + ct(inc.team) + ' team' : ''})</span><div style="margin-top:6px">${incStatus(ym, u.uid, inc.amt).replace(/Paid /, 'Received ').replace('To be paid', 'Not received yet').replace('more to be paid', 'more to come')}</div></div>
  </div>
  <h3>Targets and what is still to do</h3>
  <div class="tbl"><table><thead><tr><th>Period</th><th class="n">Target</th><th class="n">Done</th><th class="n">Still to do</th><th class="n">Done %</th><th class="n">Needed per week</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---------- sale form ---------- */
function modalHtml(M){
  const s = M.id ? S.sales.find(x => x.id === M.id) : null;
  if (M.id && !s) return null;
  const v = (k, d) => esc(s ? (s[k] ?? '') : (d ?? ''));
  const sel = (id, list, cur, lab) => `<select id="${id}">${list.map(x => `<option value="${esc(x)}" ${String(cur) === String(x) ? 'selected' : ''}>${esc(lab ? lab(x) : x)}</option>`).join('')}</select>`;
  const f = (label, inner) => `<div class="fld"><label>${label}</label>${inner}</div>`;
  const people = staff().filter(u => u.active || (s && s.exec === u.uid));
  const P = s ? pays(s) : [];
  const head = `<header><div><h2>${s ? esc(s.name) : 'New sale'}</h2>${s ? `<div class="facts"><span>${esc(s.no)}</span><span>Net <b>${inr(s.net)}</b></span><span>Received <b>${inr(recd(s))}</b></span><span>Balance <b>${inr(bal(s))}</b></span>${s.ret ? `<span class="chip bad">${s.ret.kind === 'exchange' ? 'Exchanged' : 'Returned'} ${fmtS(s.ret.day)}</span>` : s.delivered ? `<span class="chip ok">Delivered ${s.deliveredDay ? fmtS(s.deliveredDay) : ''}</span>` : '<span class="chip warn">To deliver</span>'}</div>` : ''}</div><button class="x" data-act="close" aria-label="Close">×</button></header>`;
  const form = `<div class="grid2" style="gap:6px 16px">
    <div><h3 style="margin-top:6px">Customer and sale</h3>
      ${f('Sale date', `<input id="xDay" type="date" value="${v('day', isoPlus(0))}">`)}
      ${f('Sale type', sel('xType', Object.keys(TYPES), s ? s.type : 'stock', k => TYPES[k]))}
      ${f('Customer mobile (10 digits)', `<input id="xMob" inputmode="numeric" maxlength="10" value="${v('mobile')}" autocomplete="off">`)}
      <p class="hint" id="xLead" style="margin:4px 0 0"></p>
      ${f('Customer name', `<input id="xName" value="${v('name')}" autocomplete="off">`)}
      ${f('City', `<input id="xCity" value="${v('city', 'Raipur')}" autocomplete="off">`)}
      ${f('Sale belongs to (executive)', people.length ? `<select id="xExec">${people.map(u => `<option value="${u.uid}" ${s && s.exec === u.uid ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : '<input disabled value="Create team logins first">')}
      ${f('Client came from', `<select id="xSrc"><option value="">Choose</option>${Object.keys(SRCS).map(k => `<option value="${k}" ${s && s.src === k ? 'selected' : ''}>${SRCS[k]}</option>`).join('')}</select>`)}
      ${f('New sale or exchange', sel('xKind', ['new', 'exch'], s && s.exch ? 'exch' : 'new', k => k === 'new' ? 'New sale' : 'Exchange: old Deeva jewellery taken back (no incentive)'))}
      ${f('Bill issued?', sel('xBill', ['yes', 'no'], s ? s.bill : 'yes', k => k === 'yes' ? 'Yes' : 'No, estimate only'))}
      ${f('Expected delivery date (for orders)', `<input id="xEdd" type="date" value="${v('edd')}">`)}
    </div>
    <div><h3 style="margin-top:6px">Jewellery</h3>
      ${f('Category', sel('xCat', CATS, s ? s.cat : CATS[0]))}
      <div class="grid2" style="gap:10px">${f('Pieces', `<input id="xQty" type="number" min="1" value="${v('qty', 1)}">`)}${f('Barcode / stock no.', `<input id="xBar" value="${v('barcode')}" autocomplete="off">`)}</div>
      <div class="grid2" style="gap:10px">${f('Gold', sel('xKt', KTS, s ? s.kt : '14KT'))}${f('Gold colour', sel('xCol', COLORS, s ? s.gColor : 'Yellow'))}</div>
      <div class="grid2" style="gap:10px">${f('Gold weight (g)', `<input id="xG" type="number" min="0" step="0.001" value="${v('gWt')}">`)}${f('Diamond weight (ct)', `<input id="xCt" type="number" min="0" step="0.01" value="${v('dWt')}">`)}</div>
      <div class="grid2" style="gap:10px">${f('Diamond shape', sel('xShape', SHAPES, s ? s.shape : 'Round'))}${f('IGI certificate no.', `<input id="xIgi" value="${v('igi')}" autocomplete="off">`)}</div>
      <h3>Amount</h3>
      <div class="grid2" style="gap:10px">${f('Total amount (₹)', `<input id="xTot" type="number" min="0" value="${v('total')}">`)}${f('Discount (₹)', `<input id="xDisc" type="number" min="0" value="${v('disc')}">`)}</div>
      ${s ? '' : `<h3>Received now</h3><div class="grid2" style="gap:10px">${f('UPI (₹)', '<input id="xUpi" type="number" min="0">')}${f('Cash (₹)', '<input id="xCash" type="number" min="0">')}</div>
      <div class="grid2" style="gap:10px">${f('Card (₹)', '<input id="xCard" type="number" min="0">')}${f('Bank transfer (₹)', '<input id="xBank" type="number" min="0">')}</div>`}
      ${isOwner() ? f('Purchase cost of this piece (₹). Only the owner sees this', `<input id="xCost" type="number" min="0" value="${s && S.costs[s.id] != null ? S.costs[s.id] : ''}">`) : ''}
    </div></div>
    ${f('Remarks', `<input id="xNote" value="${v('note')}" autocomplete="off">`)}
    <p class="hint bad" id="xErr"></p>
    <button class="btn gold" data-act="s-save">${s ? 'Save changes' : 'Save sale'}</button>`;
  const extra = !s ? '' : `<div class="grid2" style="margin-top:14px">
    <div><h3 style="margin-top:0">Payments received</h3>
      <div class="tbl"><table><thead><tr><th>Date</th><th>Mode</th><th class="n">Amount</th><th>By</th>${isOwner() ? '<th></th>' : ''}</tr></thead><tbody>
      ${P.map(p => `<tr><td>${fmtS(p.day)}</td><td>${esc(p.mode)}</td><td class="n">${inr(p.amt)}</td><td>${esc(p.name || '')}</td>${isOwner() ? `<td><button class="btn sm" data-act="s-paydel" data-v="${p.k}">Remove</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="5">Nothing received yet.</td></tr>'}</tbody></table></div>
      ${bal(s) ? `<div class="filters" style="margin-top:8px"><input id="pDay" type="date" value="${isoPlus(0)}" aria-label="Payment date">${sel('pMode', MODES, 'UPI')}<input id="pAmt" type="number" min="0" placeholder="Amount" value="${bal(s)}" style="width:110px" aria-label="Amount"><button class="btn sm gold" data-act="s-pay">Add payment</button></div>` : '<p class="hint">Fully paid.</p>'}
    </div>
    <div><h3 style="margin-top:0">Delivery and return</h3>
      ${s.ret ? `<p>${s.ret.kind === 'exchange' ? 'Exchanged' : 'Returned'} on ${fmtS(s.ret.day)}. Refund ${inr(s.ret.amt)}. ${esc(s.ret.reason)}</p>${isOwner() ? '<button class="btn sm" data-act="s-retundo">Remove the return</button>' : ''}`
      : `${s.delivered ? `<p>Delivered${s.deliveredDay ? ' on ' + fmtS(s.deliveredDay) : ''}. <button class="btn sm" data-act="s-deliv" data-v="0">Mark as not delivered</button></p>` : `<p><button class="btn sm gold" data-act="s-deliv" data-v="1">Mark as delivered today</button></p>`}
        <div class="fld"><label>Return, buyback or exchange of this piece</label><div class="filters">${sel('rKind', ['return', 'exchange'], 'return', k => k === 'return' ? 'Return / buyback (money given back)' : 'Exchanged for another piece')}<input id="rDay" type="date" value="${isoPlus(0)}" aria-label="Return date"><input id="rAmt" type="number" min="0" placeholder="Refund ₹" style="width:110px" aria-label="Refund"></div>
        <input id="rWhy" placeholder="Reason (required)" autocomplete="off"><div style="margin-top:6px"><button class="btn sm" data-act="s-ret">Record return</button></div></div>`}
      ${isOwner() ? `<h3>Delete</h3><div class="filters"><input id="dWhy" placeholder="Reason (required)" autocomplete="off"><button class="btn sm" data-act="s-del">Delete this sale</button></div>` : ''}
    </div></div>`;
  return head + form + extra;
}
function read(){
  const g = id => { const e = $('#' + id); return e ? e.value.trim() : ''; };
  const exec = g('xExec');
  return {day: g('xDay'), type: g('xType'), src: g('xSrc'), exch: g('xKind') === 'exch', mobile: g('xMob').replace(/\D/g, ''), name: g('xName'), city: g('xCity').replace(/\b\w/g, ch => ch.toUpperCase()), exec, execName: execName(exec),
    bill: g('xBill'), edd: g('xEdd'), cat: g('xCat'), qty: Math.max(1, num(g('xQty'))), barcode: g('xBar'), kt: g('xKt'), gColor: g('xCol'), gWt: num(g('xG')), dWt: num(g('xCt')), shape: g('xShape'), igi: g('xIgi'),
    total: num(g('xTot')), disc: num(g('xDisc')), note: g('xNote')};
}
async function save(){
  if (busy) return; const M = modal.get(), s = M.id ? S.sales.find(x => x.id === M.id) : null, d = read(), err = t => { $('#xErr').textContent = t; };
  if (!d.day || !d.name || !d.exec) return err('Please enter the sale date, the customer name and the executive.');
  if (!d.src) return err('Please choose where the client came from. It decides the incentive.');
  if (d.mobile && d.mobile.length !== 10) return err('The mobile number must have 10 digits.');
  if (!(d.total > 0)) return err('Please enter the total amount.');
  if (d.disc > d.total) return err('The discount cannot be more than the total.');
  d.net = d.total - d.disc; d.ym = d.day.slice(0, 7); d.updatedAt = Date.now(); d.leadId = M.leadId || (s && s.leadId) || '';
  const eu = S.users.find(x => x.uid === d.exec), m1 = S.users.find(x => x.role === 'manager' && x.active);
  d.mgr = eu && eu.role === 'sales' ? (S.me.role === 'manager' ? S.me.uid : (s && s.mgr) || (m1 ? m1.uid : '')) : '';
  const cost = isOwner() && $('#xCost') ? $('#xCost').value.trim() : null;
  busy = true;
  try {
    let id = M.id;
    if (s) await B.db.update('sales/' + id, d);
    else {
      id = B.db.newId('sales'); const pay = {}, me = S.me;
      [['UPI', 'xUpi'], ['Cash', 'xCash'], ['Card', 'xCard'], ['Bank transfer', 'xBank']].forEach(([mode, f], i) => { const a = num($('#' + f).value); if (a > 0) pay['p' + Date.now().toString(36) + i] = {day: d.day, mode, amt: a, by: me.uid, name: me.name, at: Date.now()}; });
      Object.assign(d, {pay, delivered: d.type === 'stock', deliveredDay: d.type === 'stock' ? d.day : '', ret: null, createdAt: Date.now(), createdBy: me.uid, createdByName: me.name});
      await B.db.counterTx('counters/sales', n => [{path: 'sales/' + id, data: Object.assign({no: 'SL-' + String(n).padStart(5, '0')}, d)}]);
    }
    if (cost !== null && cost !== '') await B.db.set('saleCosts/' + id, {cost: num(cost), at: Date.now()});
    busy = false; S.sm = d.ym; modal.set(null); render(); toast(s ? 'Changes saved.' : 'Sale saved.');
  } catch (e) { busy = false; fail(e); }
}
async function run(fn, msg){ if (busy) return; busy = true; try { await fn(); busy = false; toast(msg); } catch (e) { busy = false; fail(e); } }

function click(a, v, id){
  const M = modal.get(), s = M && M.kind === 'sale' && M.id ? S.sales.find(x => x.id === M.id) : null;
  if (a === 's-prev') { S.sm = shift(S.sm, -1); return render(); }
  if (a === 's-next') { S.sm = shift(S.sm, 1); return render(); }
  if (a === 's-clear') { Object.keys(S.sf).forEach(k => S.sf[k] = ''); return render(); }
  if (a === 's-new') return modal.set({kind: 'sale', id: null});
  if (a === 's-open') return modal.set({kind: 'sale', id});
  if (a === 's-save') return save();
  if (a === 's-dl') { if (!isOwner()) return; const L = S.sales.filter(x => x.ym === S.sm && match(x)); const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
    download('Deeva-sales-' + S.sm + '.csv', ['Bill no,Date,Type,New or exchange,Client came from,Incentive carats,Customer,Mobile,City,Executive,Category,Pieces,Barcode,Gold,Gold colour,Gold g,Diamond ct,Shape,IGI,Total,Discount,Net,Received,Balance,Delivered,Return,Remarks'].concat(L.map(x => [x.no, x.day, TYPES[x.type], x.exch ? 'Exchange' : 'New', SRCS[x.src] || '', elig(x) ? x.dWt : 0, x.name, x.mobile, x.city, x.execName, x.cat, x.qty, x.barcode, x.kt, x.gColor, x.gWt, x.dWt, x.shape, x.igi, x.total, x.disc, x.net, recd(x), bal(x), x.delivered ? 'Yes' : 'No', x.ret ? x.ret.kind + ' ' + x.ret.day : '', x.note].map(q).join(','))).join('\r\n'));
    return toast('Downloaded ' + pl(L.length, 'sale') + '.'); }
  if (a === 's-exadd') { const day = $('#ex-day').value, amt = num($('#ex-amt').value); if (!day || !(amt > 0)) return toast('Please enter the date and the amount.'); if (busy) return; busy = true;
    return B.db.set('expenses/' + B.db.newId('expenses'), {day, ym: day.slice(0, 7), kind: $('#ex-kind').value === 'in' ? 'in' : 'out', from: $('#ex-kind').value === 'direct' ? 'direct' : 'petty', cat: $('#ex-kind').value === 'in' ? 'Petty cash received' : $('#ex-cat').value, amt, note: $('#ex-note').value.trim(), by: S.me.uid, byName: S.me.name, at: Date.now()}).then(() => { busy = false; S.sm = day.slice(0, 7); render(); toast('Entry added.'); }).catch(e => { busy = false; fail(e); }); }
  if (a === 's-exdel' && isOwner()) return B.db.del('expenses/' + id).then(() => toast('Expense deleted.')).catch(fail);
  if (a === 's-exdl' && isOwner()) { const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"', L = S.exp.filter(e => e.ym === S.sm); download('Deeva-expenses-' + S.sm + '.csv', ['Date,Entry,Paid from,Received,Spent,Details,Entered by'].concat(L.map(e => [e.day, e.cat, isIn(e) ? '' : fromPetty(e) ? 'Petty cash' : 'Owner / bank', isIn(e) ? e.amt : '', isIn(e) ? '' : e.amt, e.note, e.byName].map(q).join(','))).join('\r\n')); return toast('Downloaded.'); }
  if (a === 's-incpay' && isOwner()) return B.db.set('incPaid/' + S.sm + '_' + id, {uid: id, ym: S.sm, amt: num(v), day: isoPlus(0), by: S.me.uid, at: Date.now()}).then(() => toast('Marked as paid.')).catch(fail);
  if (a === 's-incundo' && isOwner()) return B.db.del('incPaid/' + S.sm + '_' + id).then(() => toast('Marked as not paid.')).catch(fail);
  if (a === 's-buydl') { if (!isOwner()) return; const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"', L = buyerList().filter(b => S.buy === 'repeat' ? b.n > 1 : b.n === 1);
    download('Deeva-' + (S.buy === 'repeat' ? 'repeat' : 'one-time') + '-buyers.csv', ['Customer,Mobile,City,Purchases,Total,Carats,Last purchase,History'].concat(L.map(b => [b.name, b.mobile, b.city, b.n, b.amt, r2(b.ct), b.last, b.a.map(s => s.day + ' ' + s.cat + ' ' + s.net).join(' | ')].map(q).join(','))).join('\r\n')); return toast('Downloaded ' + pl(L.length, 'customer') + '.'); }
  if (a === 's-tgt') {
    const pr = period(S.tp, S.sm), ym = pr.id, old = S.targets[ym] || {}, g = i => { const e = $('#' + i); return e ? num(e.value) : 0; };
    const by = Object.assign({}, old.by || {}); staff().forEach(u => { const e = $('#tg-' + u.uid + '-amt'); if (e && !e.disabled) by[u.uid] = {amt: g('tg-' + u.uid + '-amt'), ct: g('tg-' + u.uid + '-ct')}; });
    const store = isOwner() ? {amt: g('tg-store-amt'), ct: g('tg-store-ct')} : (old.store || {});
    if (busy) return; busy = true;
    return B.db.set('targets/' + ym, {store, by, updatedAt: Date.now(), updatedBy: S.me.uid}).then(() => { busy = false; if (document.activeElement) document.activeElement.blur(); toast('Targets saved for ' + pr.name + '.'); }).catch(e => { busy = false; fail(e); });
  }
  if (!s) return;
  if (a === 's-pay') { const amt = num($('#pAmt').value), day = $('#pDay').value; if (!(amt > 0) || !day) return toast('Please enter the payment date and amount.'); return run(() => B.db.update('sales/' + s.id, {pay: {['p' + Date.now().toString(36)]: {day, mode: $('#pMode').value, amt, by: S.me.uid, name: S.me.name, at: Date.now()}}, updatedAt: Date.now()}), 'Payment added.'); }
  if (a === 's-paydel' && isOwner()) { const p = Object.assign({}, s.pay); delete p[v]; return run(() => B.db.set('sales/' + s.id, Object.assign({}, strip(s), {pay: p, updatedAt: Date.now()})), 'Payment removed.'); }
  if (a === 's-deliv') return run(() => B.db.update('sales/' + s.id, {delivered: v === '1', deliveredDay: v === '1' ? isoPlus(0) : '', updatedAt: Date.now()}), v === '1' ? 'Marked as delivered.' : 'Marked as not delivered.');
  if (a === 's-ret') { const why = $('#rWhy').value.trim(), day = $('#rDay').value; if (!why || !day) return toast('Please enter the return date and the reason.'); return run(() => B.db.update('sales/' + s.id, {ret: {kind: $('#rKind').value, day, amt: num($('#rAmt').value), reason: why, by: S.me.uid, name: S.me.name, at: Date.now()}, updatedAt: Date.now()}), 'Return recorded.'); }
  if (a === 's-retundo' && isOwner()) return run(() => B.db.set('sales/' + s.id, Object.assign({}, strip(s), {ret: null, updatedAt: Date.now()})), 'Return removed.');
  if (a === 's-del' && isOwner()) { const why = $('#dWhy').value.trim(); if (!why) return toast('Please enter the reason.'); if (busy) return; busy = true;
    return B.db.batch([{op: 'set', path: 'deleted/' + s.id, data: {kind: 'sale', no: s.no, name: s.name, mobile: s.mobile, net: s.net, day: s.day, reason: why, by: S.me.uid, byName: S.me.name, at: Date.now()}}, {op: 'del', path: 'sales/' + s.id}]).then(() => { busy = false; modal.set(null); toast('Sale deleted.'); }).catch(e => { busy = false; fail(e); }); }
}
const strip = s => { const o = Object.assign({}, s); delete o.id; return o; };
function change(t){
  if (t.id === 'sTp') { S.tp = t.value; render(); return true; }
  if (t.id === 'sBuy') { S.buy = t.value; render(); return true; }
  if (t.dataset.sf) { S.sf[t.dataset.sf] = t.value; render(); return true; }
  return false;
}
function input(t){
  if (t.id !== 'xMob') return false;
  const m = t.value.replace(/\D/g, ''), M = modal.get(), h = $('#xLead'); if (!h) return true;
  if (m.length !== 10) { h.textContent = ''; return true; }
  const l = S.leads.find(x => x.mobile === m), old = S.sales.filter(x => x.mobile === m && x.id !== M.id);
  if (l) { M.leadId = l.id; if (!$('#xName').value) $('#xName').value = l.name; const e = $('#xExec'); if (e && !M.id && [...e.options].some(o => o.value === l.owner)) e.value = l.owner; }
  if (!l && old.length && !$('#xName').value) { $('#xName').value = old[0].name; if (old[0].city) $('#xCity').value = old[0].city; }
  h.textContent = (l ? 'Lead ' + l.no + ' (' + l.ownerName + ').' : 'Not in the leads list.') + (old.length ? ' Bought ' + old.length + (old.length === 1 ? ' time' : ' times') + ' before.' : '');
  return true;
}
function watch(unsubs){
  const boss = isBoss();
  unsubs.push(B.db.watchQuery('sales', boss ? [] : [['exec', '==', S.me.uid]], list => { S.sales = list.map(x => Object.assign({id: x.id}, x.data)); render(); const M = modal.get(); if (M && M.kind === 'sale' && M.id && !document.querySelector('#modal input:focus, #modal select:focus')) modal.set(M); }, fail));
  unsubs.push(B.db.watchQuery('targets', [], list => { S.targets = {}; list.forEach(x => S.targets[x.id] = x.data); render(); }, () => {}));
  if (boss) unsubs.push(B.db.watchQuery('expenses', [], list => { S.exp = list.map(x => Object.assign({id: x.id}, x.data)); render(); }, () => {}));
  unsubs.push(B.db.watchQuery('incPaid', boss ? [] : [['uid', '==', S.me.uid]], list => { S.incPaid = {}; list.forEach(x => S.incPaid[x.id] = x.data); render(); }, () => {}));
  if (isOwner()) unsubs.push(B.db.watchQuery('saleCosts', [], list => { S.costs = {}; list.forEach(x => S.costs[x.id] = x.data.cost); render(); }, () => {}));
}
return {view, expView, modalHtml, click, change, input, watch, mine, reset, api: {bal, returned, incOf, incStatus, agg, buyerList, TYPES}};
};
