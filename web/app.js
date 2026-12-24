/* Deeva CRM — lead follow-up app. Talks only to window.CRM_BACKEND (Firebase adapter in backend.js). */
(function(){
'use strict';
const B = window.CRM_BACKEND;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const t0 = () => { const d = new Date(); d.setHours(0,0,0,0); return +d; };
const iso = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const isoPlus = n => iso(t0() + n * 864e5 + 432e5);
const dAt = ms => Math.floor((ms - t0()) / 864e5);                       /* 0 = today, -1 = yesterday */
const dStr = s => Math.round((new Date(s + 'T00:00') - t0()) / 864e5);
const fmt = ms => { const d = new Date(ms); return d.getDate() + ' ' + MON[d.getMonth()]; };
const fmtS = s => fmt(+new Date(s + 'T00:00'));
const tm = ms => { const d = new Date(ms), h = d.getHours(); return (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2,'0') + (h < 12 ? ' AM' : ' PM'); };

const ROLES = {owner: 'Owner', manager: 'Manager', sales: 'Sales'};
const SRC_LIST = ['Meta ad (WhatsApp)','Instagram DM','Facebook','Google','Walk-in','Phone call','Reference'];
const PRODUCTS = ['Solitaire ring','Diamond studs','Tennis bracelet','Necklace','Pendant',"Men's ring",'Mangalsutra','Nose pin','Other'];
const STAGES = {new:'New',contacted:'Contacted',interested:'Interested',visit:'Store visit',nego:'Negotiation',later:'Later',won:'Purchased',lost:'Not interested',pool:'No response',junk:'Junk'};
const ACTIVE = ['new','contacted','interested','visit','nego','later'];
const BADGE = {low:'Low',med:'Medium',high:'High',ni:'Not interested',junk:'Junk'}, RANK = {low:0,med:1,high:2};
const CALLK = ['na','cb','info','vb','vd','tk','later','imp'], CONN = ['cb','info','vb','vd','tk','later','won','imp'];   /* imp = spoke, from the old Excel record */
const OUT = {
  na:{t:'No answer',next:1},
  cb:{t:'Asked to call back',next:1,stage:'contacted'},
  info:{t:'Spoke: details or designs shared',next:2,stage:'interested',badge:'med'},
  vb:{t:'Store visit booked',next:2,stage:'visit',badge:'high'},
  vd:{t:'Visited the store, deciding',next:2,stage:'nego',badge:'high'},
  tk:{t:'Token / advance paid',next:3,stage:'nego',badge:'high'},
  later:{t:'Not now, later',next:30,stage:'later'},
  won:{t:'Purchased',close:1},
  lost:{t:'Not interested',close:1},
  junk:{t:'Junk: wrong number or not an enquiry',close:1}
};
const CITIES = ['Raipur','Bhilai','Durg','Bilaspur','Korba','Rajnandgaon','Other Chhattisgarh','Out of State'];
const mobOf = v => { let d = String(v).replace(/\D/g, ''); if (d.length > 10) d = d.replace(/^0+/, ''); return d.length > 10 ? d.slice(-10) : d; };   /* pasted +91 98765 43210 becomes 9876543210 */
const EXTRA = {imp:'Spoke to the customer (old Excel record)',reopen:'Sent back to calling',ok:'Review: closure accepted',badge:'Badge changed',edit:'Details changed',assign:'Lead reassigned',wa:'WhatsApp message opened'};
const ot = k => (OUT[k] || {t: EXTRA[k] || k}).t;
const REASONS = ['Price too high','Wants a natural diamond','Bought elsewhere','Did not like the designs','Family did not agree','Other'];

/* WhatsApp message for every activity. Words in {curly brackets} are filled in for each lead. The owner can edit them under Messages. */
const SIGN = '\n\nWarm regards,\n{executive}\nDeeva Lab Grown Diamonds';
const TPL = {
  new:   {t:'New enquiry: welcome', m:'Dear {name},\n\nThank you for your enquiry with Deeva Lab Grown Diamonds. I am {executive}, and I will be assisting you with your {product}.\n\nEvery Deeva piece is made with IGI-certified lab-grown diamonds and BIS-hallmarked gold. Please let me know a convenient time to call you.' + SIGN},
  na:    {t:'No answer', m:'Dear {name},\n\nI tried to reach you today regarding your enquiry for a {product}, but could not get through.\n\nPlease let me know a convenient time and I will call you back. You are also welcome to reply here.' + SIGN},
  cb:    {t:'Asked to call back', m:'Dear {name},\n\nThank you for taking my call. As requested, I will call you again on {date}.\n\nIf another time suits you better, please let me know here.' + SIGN},
  info:  {t:'Details or designs shared', m:'Dear {name},\n\nThank you for speaking with me today. As discussed, I am sharing the details and designs for your {product}.\n\nEvery piece can be customised in diamond size, gold colour and purity. I would be glad to show them to you in person at our store.' + SIGN},
  vb:    {t:'Store visit confirmed', m:'Dear {name},\n\nYour visit to Deeva Lab Grown Diamonds is confirmed for {date}.\n\nAddress: 1st Floor, Currency Tower, VIP Road, Raipur\nTimings: 10:30 AM to 9:30 PM, all days\n\nI look forward to welcoming you.' + SIGN},
  remind:{t:'Visit reminder', m:'Dear {name},\n\nA gentle reminder of your visit to Deeva Lab Grown Diamonds on {date}.\n\nAddress: 1st Floor, Currency Tower, VIP Road, Raipur\nTimings: 10:30 AM to 9:30 PM, all days\n\nPlease let me know if you would like to change the day or time.' + SIGN},
  vd:    {t:'Thank you for visiting', m:'Dear {name},\n\nThank you for visiting Deeva Lab Grown Diamonds. It was a pleasure to show you our collection.\n\nPlease take your time to decide. If you would like to see the pieces again, or have any question about the {product}, I am here to help.' + SIGN},
  tk:    {t:'Advance received', m:'Dear {name},\n\nThank you. We have received your advance for the {product}, and your order is now confirmed.\n\nI will keep you informed at every stage until it is ready.' + SIGN},
  later: {t:'Not now, later', m:'Dear {name},\n\nThank you for letting me know. I completely understand, and there is no hurry.\n\nI will get in touch again around {date}. Should you need anything before then, please message me here at any time.' + SIGN},
  follow:{t:'General follow-up', m:'Dear {name},\n\nI hope you are well. I am following up on your enquiry for a {product}.\n\nWe have some new designs which I think you will like. May I share them with you?' + SIGN},
  won:   {t:'Thank you for your purchase', m:'Dear {name},\n\nThank you for choosing Deeva Lab Grown Diamonds. We hope your {product} brings you joy for many years.\n\nYour jewellery comes with an IGI certificate, and we remain at your service for anything you need.\n\nWith gratitude,\n{executive}\nDeeva Lab Grown Diamonds'},
  lost:  {t:'Not interested: courteous close', m:'Dear {name},\n\nThank you for considering Deeva Lab Grown Diamonds, and for your time.\n\nShould you wish to look at lab-grown diamond jewellery in future, we would be delighted to assist you.' + SIGN}
};
const TPL_FOR = {na:'na',cb:'cb',info:'info',vb:'vb',vd:'vd',tk:'tk',later:'later',won:'won',lost:'lost'};

/* ---------- state ---------- */
const S = {auth:null, me:null, phase:'loading', leads:[], users:[], tpl:{}, tab:'today', badgeF:'all', whoF:'all', teamWho:'all', q:'', dataG:''};
let M = null;               /* open modal: {kind, ...} */
let form = {};
let unsubs = [];
let busy = false;
const isOwner = () => S.me && S.me.role === 'owner';
const isBoss = () => S.me && (S.me.role === 'owner' || S.me.role === 'manager');
const staff = () => S.users.filter(u => u.role !== 'owner' && (u.active || S.leads.some(l => l.owner === u.uid)));
const tplText = k => (S.tpl[k] != null ? S.tpl[k] : TPL[k].m);

function toast(t){ const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4500); }
const SALES = window.CRM_SALES({B, S, $, esc, inr, pl, fmtS, isoPlus, toast: t => toast(t), fail: e => fail(e), isOwner, isBoss, staff, render: () => render(), download: (n, t) => download(n, t), modal: {get: () => M, set: m => { M = m; drawModal(); }}});
function fail(e){ console.error(e); busy = false; toast(e && e.code === 'permission-denied' ? 'You do not have permission to do this.' : 'Could not save. Please check the internet connection and try again.'); }

/* ---------- lead helpers ---------- */
const norm = (id, d) => Object.assign({id}, d, {city: d.city || ((/City: ([^.]+)\./.exec(d.firstNote || '') || [])[1] || ''), logs: Object.entries(d.log || {}).map(([k, v]) => Object.assign({k}, v)).sort((a, b) => a.at - b.at)});
const CALLX = CALLK.concat(['lost', 'junk']);   /* every call made, also the ones that ended in Not interested or Junk */
const calls = l => l.logs.filter(x => CALLK.includes(x.out)).length;
const last = l => l.logs[l.logs.length - 1];
function officeMin(a, b){ let m = 0; const d = new Date(a); d.setHours(0,0,0,0); for (; d <= b; d.setDate(d.getDate() + 1)) { const s = new Date(d); s.setHours(10,30); const e = new Date(d); e.setHours(21,30); const x = Math.max(a, s), y = Math.min(b, e); if (y > x) m += (y - x) / 6e4; } return Math.round(m); }
const dur = m => m < 60 ? m + ' min' : m < 660 ? pl(Math.round(m / 60), 'hour') : pl(Math.round(m / 660), 'day');
const age = l => -dAt(l.created);
const worked = l => l.logs.some(x => CALLK.includes(x.out) || x.out === 'won' || x.out === 'lost' || x.out === 'junk');
const waitMin = l => worked(l) ? 0 : officeMin(l.created, Date.now());
const connected = l => l.logs.some(x => CONN.includes(x.out));
const overdue = l => ACTIVE.includes(l.stage) && l.next && dStr(l.next) < 0;
function speed(L){ const r = L.filter(l => l.resp != null).map(l => l.resp); return {avg: r.length ? Math.round(r.reduce((a, b) => a + b, 0) / r.length) : 0, in1: r.length ? Math.round(r.filter(x => x <= 60).length / r.length * 100) : 0, pend: L.filter(l => ACTIVE.includes(l.stage) && waitMin(l) >= 60).length, conn: L.length ? Math.round(L.filter(connected).length / L.length * 100) : 0}; }
function flags(l){
  const f = [], ds = l.logs.filter(x => CALLK.includes(x.out)).map(x => x.at), c = ds.length;
  if (l.stage === 'lost') { if (!connected(l)) f.push('Never spoke, yet marked Not interested'); else if (c <= 1) f.push('Closed after only 1 call'); }
  if (l.stage === 'pool' && c) { const sp = Math.round((Math.max(...ds) - Math.min(...ds)) / 864e5) + 1; if (sp <= 5) f.push('6 calls in only ' + pl(sp, 'day')); }
  return f;
}
function dueChip(l){
  if (!l.next || !ACTIVE.includes(l.stage)) return '';
  const n = dStr(l.next);
  if (n < 0) return `<span class="chip bad">${pl(-n, 'day')} late</span>`;
  if (n === 0) return `<span class="chip warn">Today</span>`;
  if (n === 1) return `<span class="chip plain">Tomorrow</span>`;
  return `<span class="chip plain">${fmtS(l.next)}</span>`;
}
function waitChip(l){
  if (!ACTIVE.includes(l.stage)) return '';
  const w = waitMin(l); if (w >= 60) return ` <span class="chip bad">First call pending for ${dur(w)}</span>`;
  const a = age(l); return a >= 8 && l.stage !== 'later' ? ` <span class="chip warn">${a} days old</span>` : '';
}
const badgeChip = l => l.stage === 'won' ? `<span class="chip ok">Customer</span>` : `<span class="chip b-${l.badge}">${BADGE[l.badge]}</span>`;
const stageChip = l => `<span class="chip plain">${STAGES[l.stage]}</span>`;
const group = l => l.stage === 'won' ? 'cust' : l.badge;
const byUser = (x, u) => x.by === u.uid || (u.prevUids || []).includes(x.by);
const mine = () => S.leads.filter(l => isBoss() ? (S.whoF === 'all' || l.owner === S.whoF) : true);
const canEdit = l => isBoss() || l.owner === S.me.uid;
function fill(k, l, date){
  const d = date || (l.next ? fmtS(l.next) : 'the agreed date');
  return tplText(k).replace(/\{name\}/g, l.name).replace(/\{executive\}/g, S.me.role === 'owner' ? l.ownerName : S.me.name).replace(/\{product\}/g, (l.product || 'jewellery').toLowerCase()).replace(/\{date\}/g, d);
}

/* ---------- list rows ---------- */
function rowHtml(l){
  const la = last(l);
  return `<div class="row">
    <div><div class="nm">${esc(l.name)} ${dueChip(l)}${waitChip(l)}</div>
      <div class="meta">${esc(l.no)} · ${esc(l.product)}${l.budget ? ' · ' + inr(l.budget) : ''} · ${esc(l.source)}${l.city ? ' · ' + esc(l.city) : ''}${isBoss() ? ' · ' + esc(l.ownerName) : ''}</div></div>
    <div class="note">${la ? `<span class="meta">${fmt(la.at)} · ${ot(la.out)}</span><br>${esc(la.note)}` : '<span class="meta">Not called yet</span>'}</div>
    <div class="act">${badgeChip(l)} ${stageChip(l)} <span class="chip plain">${pl(calls(l), 'call')}</span>
      <button class="btn sm" data-act="open" data-id="${l.id}">${ACTIVE.includes(l.stage) ? 'Update' : 'Ledger'}</button></div>
  </div>`;
}
const listHtml = (a, emptyMsg) => `<div class="list">${a.length ? a.map(rowHtml).join('') : `<div class="empty">${emptyMsg}</div>`}</div>`;
const whoFilter = () => isBoss() ? `<select id="whoF" aria-label="Whose leads"><option value="all">Whole team</option>${staff().map(u => `<option value="${u.uid}" ${S.whoF === u.uid ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : '';

/* ---------- views ---------- */
function vToday(){
  const a = mine().filter(l => ACTIVE.includes(l.stage) && l.next);
  const over = a.filter(l => dStr(l.next) < 0).sort((x, y) => x.next < y.next ? -1 : 1);
  const fresh = a.filter(l => dStr(l.next) === 0 && !worked(l));
  const tod = a.filter(l => dStr(l.next) === 0 && worked(l));
  const up = a.filter(l => dStr(l.next) > 0 && dStr(l.next) <= 7).sort((x, y) => x.next < y.next ? -1 : 1);
  const tl = mine().flatMap(l => l.logs.filter(x => dAt(x.at) === 0)), done = tl.filter(x => CALLX.includes(x.out)).length, closed = tl.filter(x => x.out === 'lost' || x.out === 'junk').length;
  const added = mine().filter(l => !l.imp && dAt(l.created) === 0).length, wu = isBoss() ? (S.users.find(u => u.uid === S.whoF) || null) : S.me;
  const view = S.tdView || 'today', day = S.tdDate || isoPlus(1), cnt = n => a.filter(l => l.next === isoPlus(n)).length;
  const strip = [...Array(8)].map((_, n) => `<button class="btn sm${(view === 'today' && n === 0) || (view === 'date' && day === isoPlus(n)) ? ' gold' : ''}" data-act="tdDay" data-v="${n === 0 ? '' : isoPlus(n)}">${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : fmtS(isoPlus(n))} (${n === 0 ? over.length + fresh.length + tod.length : cnt(n)})</button>`).join('');
  const head = `<h2>Today's work</h2><p class="sub">This list builds itself. A call cannot be saved without the next follow-up date. Once a lead is updated it leaves today's list and appears on the day of its next follow-up.</p>
  <div class="filters">${whoFilter()} <label for="tdView" class="meta">Show</label> <select id="tdView">${[['today', "Today's work"], ['done', 'Work done today'], ['date', 'One date'], ['next7', 'Next 7 days'], ['last7', 'Worked on in the last 7 days']].map(([k, t]) => `<option value="${k}" ${view === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${view === 'date' ? ` <input id="tdDate" type="date" value="${day}" aria-label="Date">` : ''}</div>
  <div class="filters">${strip}</div>`;
  if (view === 'done') return head + dayWork(wu);
  if (view === 'date') { const L = a.filter(l => l.next === day); return head + `<h3>Follow-ups on ${fmtS(day)} (${L.length})</h3>${listHtml(L, 'No follow-up is set for this date.')}`; }
  if (view === 'next7') return head + `<h3>Next 7 days (${up.length})</h3>${listHtml(up, 'Nothing scheduled in the next 7 days.')}`;
  if (view === 'last7') { const L = mine().filter(l => l.logs.some(x => dAt(x.at) >= -6 && (CALLK.includes(x.out) || x.out === 'won' || x.out === 'lost'))).sort((x, y) => last(y).at - last(x).at); return head + `<h3>Worked on in the last 7 days (${L.length})</h3>${listHtml(L, 'No lead was worked on in the last 7 days.')}`; }
  return head + `<div class="kpis">
    <div class="kpi bad"><b>${over.length}</b><span>Overdue follow-ups (do these first)</span></div>
    <div class="kpi"><b>${fresh.length}</b><span>New leads, first call pending</span></div>
    <div class="kpi"><b>${tod.length}</b><span>Follow-ups due today</span></div>
    <button class="kpi ok" data-act="tdDone"><b>${done}</b><span>Calls done today${closed ? ' (' + closed + ' of them ended in Junk or Not interested)' : ''}. Press to see all</span></button>
    <button class="kpi" data-act="tdDone" data-v="new"><b>${added}</b><span>Leads added today. Press to see them</span></button>
  </div>
  <h3>Overdue</h3>${listHtml(over, 'No overdue follow-ups.')}
  <h3>New leads: please call within 15 minutes</h3>${listHtml(fresh, 'No new lead is waiting.')}
  <h3>Due today</h3>${listHtml(tod, over.length + fresh.length ? 'Nothing else is due today.' : "Today's work is finished.")}`;
}
function vLeads(){
  const base = mine().filter(l => l.stage !== 'won'), all = base.filter(l => l.badge !== 'junk');
  const c = {}; base.forEach(l => c[l.badge] = (c[l.badge] || 0) + 1);
  let a = S.badgeF === 'all' ? all : base.filter(l => l.badge === S.badgeF);
  if (S.q) a = a.filter(l => (l.name + ' ' + l.mobile + ' ' + l.product + ' ' + l.no + ' ' + l.city).toLowerCase().includes(S.q.toLowerCase()));
  return `<h2>Leads</h2><p class="sub">Every lead is a prospect until the sale is closed. Once purchased, it moves to Customers. A new lead starts as Low and its badge rises with the call results.</p>
  <div class="filters"><input id="q" placeholder="Name, number, product, city" value="${esc(S.q)}" aria-label="Search">${whoFilter()}</div>
  <div class="filters"><button class="pill" data-act="bf" data-v="all" aria-pressed="${S.badgeF === 'all'}">All ${all.length}</button>
  ${Object.keys(BADGE).map(b => `<button class="pill" data-act="bf" data-v="${b}" aria-pressed="${S.badgeF === b}">${BADGE[b]} ${c[b] || 0}</button>`).join('')}</div>
  ${listHtml(a.sort((x, y) => (x.next || '9') < (y.next || '9') ? -1 : 1), 'No leads here yet. Use "+ New lead" to add one.')}`;
}
function vCust(){
  const a = mine().filter(l => l.stage === 'won');
  return `<h2>Customers</h2><p class="sub">Only people whose sale is closed. Their full lead ledger stays with them.</p>
  <div class="tbl"><table><thead><tr><th>Customer</th><th>Purchased</th><th class="n">Bill</th><th>Date</th><th>Sold by</th><th>Lead source</th><th></th></tr></thead><tbody>
  ${a.map(l => `<tr><td><b>${esc(l.name)}</b></td><td>${esc(l.product)}</td><td class="n">${inr(l.value)}</td><td>${fmt(last(l).at)}</td><td>${esc(l.ownerName)}</td><td>${esc(l.source)}</td><td><button class="btn sm" data-act="open" data-id="${l.id}">Ledger</button></td></tr>`).join('') || '<tr><td colspan="7">No customers yet.</td></tr>'}
  </tbody></table></div>`;
}
const teamSel = () => `<label for="teamWho" class="meta">Report of</label> <select id="teamWho"><option value="all">Whole team</option>${staff().map(u => `<option value="${u.uid}" ${S.teamWho === u.uid ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`;
const vPerson = (u, own) => vPerson0(u, own) + dayWork(u) + pointsCard(u) + SALES.mine(u);
/* everything done on one day, entry by entry: for one person, or (u = null) for the whole team */
function dayWork(u){
  const day = S.wkDay || isoPlus(0), on = ms => iso(ms) === day, G = {}, order = [];
  const put = (l, e) => { if (!G[l.id]) { G[l.id] = {l, e: []}; order.push(l.id); } G[l.id].e.push(e); };
  S.leads.forEach(l => {
    if (!l.imp && on(l.created) && (!u || l.createdBy === u.uid || (u.prevUids || []).includes(l.createdBy))) put(l, {at: l.created, who: l.createdByName, k: 'new', what: 'New lead added', note: l.firstNote});
    l.logs.forEach(x => { if (on(x.at) && CALLX.includes(x.out) && (!u || byUser(x, u))) put(l, {at: x.at, who: x.name, k: x.out, what: ot(x.out), note: x.note}); });
  });
  const A = order.map(id => G[id]), E = A.flatMap(g => g.e), calls = E.filter(e => e.k !== 'new'), n = k => E.filter(e => e.k === k).length;
  const fwd = calls.filter(e => e.k !== 'junk' && e.k !== 'lost').length, f = S.wkF || '';
  const keys = Object.keys(OUT).filter(k => n(k)).sort((a, b) => n(b) - n(a));
  const pill = (k, t, c) => `<button class="pill" data-act="wkF" data-v="${k}" aria-pressed="${f === k}">${t} <b>${c}</b></button>`;
  const V = A.filter(g => !f || g.e.some(e => e.k === f)).sort((a, b) => b.e[b.e.length - 1].at - a.e[a.e.length - 1].at);
  const sales = (S.sales || []).filter(x => x.createdAt && on(x.createdAt) && (!u || x.createdBy === u.uid || x.exec === u.uid));
  return `<h3>Work done on ${fmtS(day)}${u ? ': ' + esc(u.name) : ': whole team'}</h3>
  <div class="filters"><label for="wkDay" class="meta">Date</label> <input id="wkDay" type="date" value="${day}" max="${isoPlus(0)}"></div>
  <div class="box"><b style="font-size:26px">${calls.length}</b> <b>calls done</b><br>${fwd} carried forward to a next date · ${n('junk')} went to Junk · ${n('lost')} Not interested${n('new') ? `<br>${pl(n('new'), 'new lead')} added` : ''}${sales.length ? `<br>${pl(sales.length, 'sale')} entered: ${sales.map(x => esc(x.name) + ' ' + inr(x.net)).join(', ')}` : ''}</div>
  <p class="sub">Press a result to see only those customers.</p>
  <div class="filters">${pill('', 'All calls', calls.length)}${keys.map(k => pill(k, ot(k), n(k))).join('')}${n('new') ? pill('new', 'New leads added', n('new')) : ''}</div>
  <div class="list">${V.map(g => { const l = g.l, open = ACTIVE.includes(l.stage) && l.next;
    return `<div class="row"><div><div class="nm">${esc(l.name)} ${badgeChip(l)}</div><div class="meta">${esc(l.no)}${l.city ? ' · ' + esc(l.city) : ''}${u ? '' : ' · ' + esc(l.ownerName)}</div></div>
    <div class="note">${g.e.map(e => `<b>${esc(e.what)}</b> <span class="meta">saved at ${tm(e.at)}${u || !e.who ? '' : ' by ' + esc(e.who)}</span>${e.note ? '<br>' + esc(e.note) : ''}`).join('<br>')}<br><span class="meta">${open ? 'Next follow-up: <b>' + fmtS(l.next) + '</b>' : l.stage === 'won' ? 'Purchased' : 'Closed: ' + (STAGES[l.stage] || '')}</span></div>
    <div class="act"><button class="btn sm" data-act="open" data-id="${l.id}">Open ledger</button></div></div>`; }).join('') || `<div class="row"><div class="meta">Nothing here for this date.</div></div>`}</div>`;
}
/* ---------- performance points ---------- */
const PTS = {call: 1, spoke: 2, lead: 2, vb: 5, vd: 10, tk: 10, sale: 20, carat: 10};
const PTS_NOTE = 'Points: 1 for every call, 2 more when the customer was spoken to, 2 for a new lead entered, 5 for a store visit booked, 10 for a customer attended in the store, 10 for a token, 20 for every sale and 10 for every carat sold.';
const m0 = () => { const d = new Date(t0()); d.setDate(1); return +d; };
function pointsOf(u, test){
  const mine = x => byUser(x, u) && test(x.at), lg = S.leads.flatMap(l => l.logs.filter(mine).map(x => ({x, id: l.id})));
  const n = k => lg.filter(o => o.x.out === k).length, calls = lg.filter(o => CALLX.includes(o.x.out)).length, spoke = lg.filter(o => CALLX.includes(o.x.out) && o.x.out !== 'na' && o.x.out !== 'junk').length;
  const worked = new Set(lg.filter(o => OUT[o.x.out]).map(o => o.id)).size, days = new Set(lg.map(o => dAt(o.x.at))).size;
  const nl = S.leads.filter(l => (l.createdBy === u.uid || (u.prevUids || []).includes(l.createdBy)) && test(l.created)).length;
  const sl = (S.sales || []).filter(x => x.exec === u.uid && !(x.ret && x.ret.kind === 'return') && test(+new Date(x.day + 'T12:00'))), ct = sl.reduce((t, x) => t + (Number(x.dWt) || 0), 0);
  return {calls, spoke, worked, days, nl, vb: n('vb'), vd: n('vd'), sales: sl.length, ct: Math.round(ct * 100) / 100,
    pts: Math.round(calls * PTS.call + spoke * PTS.spoke + nl * PTS.lead + n('vb') * PTS.vb + n('vd') * PTS.vd + n('tk') * PTS.tk + sl.length * PTS.sale + ct * PTS.carat)};
}
function pointsCard(u){
  const a = pointsOf(u, ms => dAt(ms) === 0), w = pointsOf(u, ms => dAt(ms) >= -6 && dAt(ms) <= 0), m = pointsOf(u, ms => ms >= m0());
  return `<h3>Performance points</h3><div class="kpis">
    <div class="kpi ${a.pts ? 'ok' : 'bad'}"><b>${a.pts}</b><span>Points today (${pl(a.worked, 'lead')} worked on, ${pl(a.calls, 'call')})</span></div>
    <div class="kpi"><b>${w.pts}</b><span>Points in the last 7 days</span></div>
    <div class="kpi"><b>${m.pts}</b><span>Points this month (${pl(m.days, 'day')} active)</span></div>
  </div><p class="hint">${PTS_NOTE}</p>`;
}
function pointsTable(){
  const rows = staff().map(u => ({u, a: pointsOf(u, ms => dAt(ms) === 0), m: pointsOf(u, ms => ms >= m0())})).sort((x, y) => y.m.pts - x.m.pts);
  return `<h3>Performance points: today and this month</h3>
  <div class="tbl"><table><thead><tr><th>Name</th><th class="n">Leads worked today</th><th class="n">Calls today</th><th class="n">Points today</th><th class="n">Calls, month</th><th class="n">Spoke</th><th class="n">New leads</th><th class="n">Customers attended</th><th class="n">Sales</th><th class="n">Carats</th><th class="n">Days active</th><th class="n">Points, month</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td><b>${esc(r.u.name)}</b>${r.a.worked + r.a.nl + r.a.sales ? '' : ' <span class="chip bad">No work today</span>'}</td><td class="n">${r.a.worked}</td><td class="n">${r.a.calls}</td><td class="n"><b>${r.a.pts}</b></td><td class="n">${r.m.calls}</td><td class="n">${r.m.spoke}</td><td class="n">${r.m.nl}</td><td class="n">${r.m.vd}</td><td class="n">${r.m.sales}</td><td class="n">${r.m.ct}</td><td class="n">${r.m.days}</td><td class="n"><b>${r.m.pts}</b></td></tr>`).join('') || '<tr><td colspan="12">No team members yet.</td></tr>'}
  </tbody></table></div><p class="hint">${PTS_NOTE}</p>`;
}
/* leads that rose to Medium or High and then became Not interested, and leads open for 90 days or more */
const peakOf = l => l.logs.reduce((m, x) => Math.max(m, RANK[(OUT[x.out] || {}).badge] || 0), 0);
const lastNote = l => { const a = l.logs.filter(x => x.note && (OUT[x.out] || x.out === 'imp')); return a.length ? a[a.length - 1].note : (l.firstNote || ''); };
function lostTables(){
  const who = S.teamDrop || '', f = l => !who || l.owner === who;
  const drop = S.leads.filter(l => (l.stage === 'lost' || l.badge === 'ni') && peakOf(l) >= 1 && f(l)).sort((x, y) => y.updatedAt - x.updatedAt);
  const stuck = S.leads.filter(l => ACTIVE.includes(l.stage) && age(l) >= 90 && f(l)).sort((x, y) => x.created - y.created);
  const lastCall = l => { const a = l.logs.filter(x => CALLK.includes(x.out)); return a.length ? fmt(a[a.length - 1].at) : 'Never called'; };
  return `<h3>Why leads are being lost</h3>
  <div class="filters"><label for="teamDrop" class="meta">Executive</label> <select id="teamDrop"><option value="">Everyone</option>${staff().map(u => `<option value="${u.uid}" ${who === u.uid ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>
  <p class="sub">Was Medium or High, now Not interested (${drop.length}). These customers showed interest and then dropped: read the reason and the last remark.</p>
  <div class="tbl"><table><thead><tr><th>Lead</th><th>Executive</th><th>Had reached</th><th class="n">Calls</th><th>Reason given</th><th>Last remark</th><th></th></tr></thead><tbody>
  ${drop.slice(0, 200).map(l => `<tr><td><b>${esc(l.name)}</b><br><span class="meta">${esc(l.no)} · ${esc(l.source || '')}</span></td><td>${esc(l.ownerName)}</td><td><span class="chip ${peakOf(l) === 2 ? 'ok' : 'warn'}">${peakOf(l) === 2 ? 'High' : 'Medium'}</span></td><td class="n">${calls(l)}</td><td>${esc(l.reason || 'Not given')}</td><td>${esc(lastNote(l))}</td><td><button class="btn sm" data-act="open" data-id="${l.id}">Open</button></td></tr>`).join('') || '<tr><td colspan="7">No such lead.</td></tr>'}
  </tbody></table></div>
  <p class="sub">Open for 90 days or more without a purchase (${stuck.length}).</p>
  <div class="tbl"><table><thead><tr><th>Lead</th><th>Executive</th><th>Badge</th><th class="n">Days old</th><th class="n">Calls</th><th>Last call</th><th>Last remark</th><th></th></tr></thead><tbody>
  ${stuck.slice(0, 200).map(l => `<tr><td><b>${esc(l.name)}</b><br><span class="meta">${esc(l.no)} · ${esc(l.source || '')}</span></td><td>${esc(l.ownerName)}</td><td>${BADGE[l.badge] || ''}</td><td class="n">${age(l)}</td><td class="n">${calls(l)}</td><td>${lastCall(l)}</td><td>${esc(lastNote(l))}</td><td><button class="btn sm" data-act="open" data-id="${l.id}">Open</button></td></tr>`).join('') || '<tr><td colspan="8">No lead is that old yet.</td></tr>'}
  </tbody></table></div>`;
}
function vPerson0(u, own){
  const L = S.leads.filter(l => l.owner === u.uid), logs = L.flatMap(l => l.logs.filter(x => byUser(x, u)));
  const cl = logs.filter(x => CALLX.includes(x.out)), sp = speed(L);
  const d30 = new Set(logs.filter(x => dAt(x.at) >= -29).map(x => dAt(x.at))).size;
  const act = L.filter(l => ACTIVE.includes(l.stage) && l.next);
  const over = act.filter(l => dStr(l.next) < 0), tod = act.filter(l => dStr(l.next) === 0), up = act.filter(l => dStr(l.next) > 0).sort((x, y) => x.next < y.next ? -1 : 1);
  const won = L.filter(l => l.stage === 'won'), sales = won.reduce((s, l) => s + (l.value || 0), 0);
  const c = (a, k) => a.filter(x => x.out === k).length;
  const dayRows = [...Array(14)].map((_, i) => { const a = logs.filter(x => dAt(x.at) === -i), k = a.filter(x => CALLX.includes(x.out)); return {d: t0() - i * 864e5, i, calls: k.length, conn: k.filter(x => x.out !== 'na').length, na: c(a, 'na'), vb: c(a, 'vb'), vd: c(a, 'vd'), won: c(a, 'won')}; });
  const outs = Object.keys(OUT).map(k => ({k, n: c(logs, k)})), mx = Math.max(...outs.map(o => o.n), 1);
  const bd = ['low','med','high','ni','junk','cust'].map(g => ({g, n: L.filter(l => group(l) === g).length})), mx2 = Math.max(...bd.map(o => o.n), 1);
  return `<h2>${own ? 'My report' : esc(u.name) + "'s report"}</h2><p class="sub">${own ? 'Your own work only' : ROLES[u.role] + '. Only ' + esc(u.name) + "'s work"}: days worked, calls made, follow-ups running and follow-ups overdue.${own ? ' This report cannot be downloaded.' : ''}</p>
  ${own ? '' : `<div class="filters">${teamSel()}</div>`}
  <div class="kpis">
    <div class="kpi"><b>${d30} / 30</b><span>Days worked (last 30 days)</span></div>
    <div class="kpi"><b>${cl.length}</b><span>Total calls</span></div>
    <div class="kpi"><b>${cl.filter(x => dAt(x.at) === 0).length}</b><span>Calls today</span></div>
    <div class="kpi"><b>${act.length}</b><span>Follow-ups running</span></div>
    <div class="kpi bad"><b>${over.length}</b><span>Overdue follow-ups</span></div>
    <div class="kpi"><b>${L.length}</b><span>Total leads</span></div>
    <div class="kpi"><b>${sp.conn}%</b><span>Leads spoken to</span></div>
    <div class="kpi"><b>${dur(sp.avg)}</b><span>Average time to first call</span></div>
    <div class="kpi ${sp.pend ? 'bad' : ''}"><b>${sp.pend}</b><span>First call pending over 1 hour</span></div>
    <div class="kpi ok"><b>${won.length}</b><span>Sales closed (${L.length ? Math.round(won.length / L.length * 100) : 0}%)</span></div>
    <div class="kpi ok"><b>${inr(sales)}</b><span>Sales</span></div>
  </div>
  <h3>Day-wise work (last 14 days)</h3>
  <div class="tbl"><table><thead><tr><th>Date</th><th class="n">Calls</th><th class="n">Spoke</th><th class="n">No answer</th><th class="n">Visit booked</th><th class="n">Visited</th><th class="n">Sale</th><th></th></tr></thead><tbody>
  ${dayRows.map(r => `<tr><td><b>${fmt(r.d)}</b>${r.i === 0 ? ' (today)' : ''}</td><td class="n">${r.calls}</td><td class="n">${r.conn}</td><td class="n">${r.na}</td><td class="n">${r.vb}</td><td class="n">${r.vd}</td><td class="n">${r.won}</td><td>${r.calls + r.won ? '' : '<span class="chip plain">No entry</span>'}</td></tr>`).join('')}
  </tbody></table></div>
  <div class="grid2" style="margin-top:6px">
    <div><h3>Call results</h3><div class="list" style="padding:10px 14px">${outs.map(o => `<div class="bar" style="grid-template-columns:210px 1fr 40px"><span>${OUT[o.k].t}</span><i style="width:${o.n / mx * 100}%"></i><span>${o.n}</span></div>`).join('')}</div></div>
    <div><h3>Leads by badge</h3><div class="list" style="padding:10px 14px">${bd.map(o => `<div class="bar"><span>${o.g === 'cust' ? 'Customers' : BADGE[o.g]}</span><i style="width:${o.n / mx2 * 100}%"></i><span>${o.n}</span></div>`).join('')}</div></div>
  </div>
  <h3>Overdue follow-ups (${over.length})</h3>${listHtml(over, 'No overdue follow-ups.')}
  <h3>Due today (${tod.length})</h3>${listHtml(tod, 'Nothing pending today.')}
  <h3>Upcoming follow-ups (${up.length})</h3>${listHtml(up, 'Nothing scheduled.')}`;
}
function vTeam(){
  const pu = S.users.find(u => u.uid === S.teamWho);
  if (pu) return vPerson(pu, false);
  const rows = staff().map(u => {
    const L = S.leads.filter(l => l.owner === u.uid), logs = L.flatMap(l => l.logs.filter(x => byUser(x, u) && CALLX.includes(x.out)));
    const won = L.filter(l => l.stage === 'won');
    return {u, total: L.length, newW: L.filter(l => dAt(l.created) >= -7).length, ct: logs.filter(x => dAt(x.at) === 0).length, c7: logs.filter(x => dAt(x.at) >= -7).length,
      over: L.filter(overdue).length, high: L.filter(l => group(l) === 'high').length, won: won.length, sales: won.reduce((s, l) => s + (l.value || 0), 0)};
  });
  const tot = k => rows.reduce((s, r) => s + r[k], 0);
  const bySrc = SRC_LIST.map(s => { const L = S.leads.filter(l => l.source === s); return {s, n: L.length, conn: L.filter(connected).length, vis: L.filter(l => l.visited).length, won: L.filter(l => l.stage === 'won').length}; });
  const bd = ['low','med','high','ni','junk','cust'].map(g => ({g, n: S.leads.filter(l => group(l) === g).length})), mx = Math.max(...bd.map(f => f.n), 1);
  const leak = S.leads.filter(l => ACTIVE.includes(l.stage) && l.next && (dStr(l.next) <= -3 || (calls(l) >= 4 && ['new','contacted'].includes(l.stage)))).sort((x, y) => x.next < y.next ? -1 : 1);
  return `<h2>Team report</h2><p class="sub">At a glance: who is calling how much, who holds how many leads, whose follow-ups are overdue and who is converting. Choose a name to open that person's full report. Only the owner sees this page.</p>
  <div class="filters">${teamSel()} <button class="btn sm" data-act="dl" data-v="all">Download all leads</button></div>
  <div class="kpis">
    <div class="kpi"><b>${S.leads.length}</b><span>Total leads</span></div>
    <div class="kpi"><b>${tot('ct')}</b><span>Calls today</span></div>
    <div class="kpi bad"><b>${tot('over')}</b><span>Overdue follow-ups</span></div>
    <div class="kpi ok"><b>${tot('won')}</b><span>Sales closed</span></div>
    <div class="kpi ok"><b>${inr(tot('sales'))}</b><span>Sales</span></div>
  </div>
  ${dayWork(null)}
  ${pointsTable()}
  <h3>Who is doing how much</h3>
  <div class="tbl"><table><thead><tr><th>Name</th><th class="n">Leads</th><th class="n">New this week</th><th class="n">Calls today</th><th class="n">Calls, 7 days</th><th class="n">Overdue</th><th class="n">High leads</th><th class="n">Won</th><th class="n">Conversion</th><th class="n">Sales</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td><button class="btn sm" data-act="person" data-v="${r.u.uid}">${esc(r.u.name)}</button> <span class="meta">${ROLES[r.u.role]}</span></td><td class="n">${r.total}</td><td class="n">${r.newW}</td><td class="n">${r.ct}</td><td class="n">${r.c7}</td><td class="n">${r.over ? `<span class="chip bad">${r.over}</span>` : 0}</td><td class="n">${r.high}</td><td class="n">${r.won}</td><td class="n">${r.total ? Math.round(r.won / r.total * 100) : 0}%</td><td class="n">${inr(r.sales)}</td></tr>`).join('') || '<tr><td colspan="10">No team members yet. Add them under Team.</td></tr>'}
  </tbody></table></div>
  ${lostTables()}
  <h3>Speed and ageing</h3>
  <p class="sub">The clock starts when the lead is entered and runs only in store hours (10:30 AM to 9:30 PM). Ageing shows how old the open leads are.</p>
  <div class="tbl"><table><thead><tr><th>Name</th><th class="n">Spoken to</th><th class="n">First call (avg)</th><th class="n">Within 1 hour</th><th class="n">First call pending</th><th class="n">0-3 days</th><th class="n">4-7 days</th><th class="n">8-15 days</th><th class="n">16+ days</th></tr></thead><tbody>
  ${staff().map(u => { const L = S.leads.filter(l => l.owner === u.uid), s = speed(L), A = L.filter(l => ACTIVE.includes(l.stage) && l.stage !== 'later').map(age), b = (lo, hi) => A.filter(x => x >= lo && x <= hi).length; return `<tr><td><b>${esc(u.name)}</b></td><td class="n">${s.conn}%</td><td class="n">${dur(s.avg)}</td><td class="n">${s.in1}%</td><td class="n">${s.pend ? `<span class="chip bad">${s.pend}</span>` : 0}</td><td class="n">${b(0,3)}</td><td class="n">${b(4,7)}</td><td class="n">${b(8,15)}</td><td class="n">${b(16,9999) ? `<span class="chip warn">${b(16,9999)}</span>` : 0}</td></tr>`; }).join('')}
  </tbody></table></div>
  <div class="grid2" style="margin-top:6px">
    <div><h3>Leads by badge</h3><div class="list" style="padding:10px 14px">${bd.map(f => `<div class="bar"><span>${f.g === 'cust' ? 'Customers' : BADGE[f.g]}</span><i style="width:${f.n / mx * 100}%"></i><span>${f.n}</span></div>`).join('')}</div></div>
    <div><h3>Where leads come from</h3><div class="tbl"><table><thead><tr><th>Source</th><th class="n">Leads</th><th class="n">Spoke</th><th class="n">Visited</th><th class="n">Won</th></tr></thead><tbody>
    ${bySrc.map(r => `<tr><td>${r.s}</td><td class="n">${r.n}</td><td class="n">${r.conn}</td><td class="n">${r.vis}</td><td class="n">${r.won}</td></tr>`).join('')}</tbody></table></div></div>
  </div>
  <h3>Leads slipping (3+ days overdue, or 4+ calls with no progress)</h3>${listHtml(leak, 'No lead is slipping.')}`;
}
const canOk = l => isOwner() || (S.me.role === 'manager' && l.owner !== S.me.uid);
function revRow(l){
  const f = flags(l), ds = l.logs.filter(x => CALLK.includes(x.out));
  return `<div class="row"><div><div class="nm">${esc(l.name)} ${stageChip(l)}</div><div class="meta">Closed by ${esc(l.ownerName)} · ${esc(l.source)} · came ${pl(age(l), 'day')} ago</div></div>
  <div class="note">${l.reason ? 'Reason: ' + esc(l.reason) + '<br>' : ''}<span class="meta">${pl(ds.length, 'call')}${ds.length ? ' (' + fmt(ds[0].at) + ' to ' + fmt(ds[ds.length - 1].at) + ')' : ''}</span> ${f.map(x => `<span class="chip bad">${esc(x)}</span>`).join(' ')}</div>
  <div class="act">${l.review === 'pending' ? (canOk(l) ? `<button class="btn sm" data-act="rok" data-id="${l.id}">Accept</button>` : `<span class="chip plain">Owner will check</span>`) : `<span class="chip ok">Accepted by ${esc(l.okByName || '')}</span>`}${canOk(l) ? ` <button class="btn sm" data-act="rre" data-id="${l.id}">Send back</button>` : ''} <button class="btn sm" data-act="open" data-id="${l.id}">Ledger</button></div></div>`;
}
function vReview(){
  const C = S.leads.filter(l => ['lost','pool','junk'].includes(l.stage) && l.review);
  const pend = C.filter(l => l.review === 'pending'), ok = C.filter(l => l.review === 'ok'), sus = C.filter(l => flags(l).length);
  const re = S.leads.filter(l => l.logs.some(x => x.out === 'reopen'));
  const rl = a => `<div class="list">${a.length ? a.map(revRow).join('') : '<div class="empty">Nothing in this list.</div>'}</div>`;
  return `<h2>Review of closed leads</h2><p class="sub">A lead marked Not interested or No response is not simply dropped. The manager checks it first, and the owner can open any of them later and send it back to calling. A red mark appears on its own where too little work was done.</p>
  <div class="kpis">
    <div class="kpi bad"><b>${pend.length}</b><span>Awaiting review</span></div>
    <div class="kpi bad"><b>${sus.length}</b><span>With a red mark</span></div>
    <div class="kpi ok"><b>${ok.length}</b><span>Accepted</span></div>
    <div class="kpi"><b>${re.length}</b><span>Sent back to calling</span></div>
  </div>
  <h3>Who closed how many leads</h3>
  <div class="tbl"><table><thead><tr><th>Name</th><th class="n">Total leads</th><th class="n">Not interested</th><th class="n">No response</th><th class="n">Closed</th><th class="n">Red marks</th><th class="n">Sent back</th></tr></thead><tbody>
  ${staff().map(u => { const L = S.leads.filter(l => l.owner === u.uid), n = s => L.filter(l => l.stage === s).length, cl = n('lost') + n('pool') + n('junk'), fl = L.filter(l => flags(l).length).length; return `<tr><td><b>${esc(u.name)}</b></td><td class="n">${L.length}</td><td class="n">${n('lost')}</td><td class="n">${n('pool')}</td><td class="n">${L.length ? Math.round(cl / L.length * 100) : 0}%</td><td class="n">${fl ? `<span class="chip bad">${fl}</span>` : 0}</td><td class="n">${re.filter(l => l.owner === u.uid).length}</td></tr>`; }).join('')}
  </tbody></table></div>
  <h3>Awaiting review (${pend.length})</h3>${rl(pend)}
  <h3>Accepted (${ok.length})</h3>${rl(ok)}`;
}
const GROUPS = {
  low:{t:'Low',d:'New leads and people not yet reached. Campaign idea: brand, IGI certificate and the store.'},
  med:{t:'Medium',d:'Spoke and received details or designs, but no visit yet. Campaign idea: new designs, reviews, invitation to the store.'},
  high:{t:'High',d:'Visit booked, visited or token paid. Campaign idea: an offer.'},
  ni:{t:'Not interested',d:'Said no, with the reason recorded. Campaign idea: a later offer, by reason.'},
  junk:{t:'Junk',d:'Wrong numbers and people who never enquired. Keep them out of every campaign.'},
  cust:{t:'Customers',d:'Already purchased. For new collections and referrals; keep them out of lead ads.'}
};
function vData(){
  const g = {}; S.leads.forEach(l => (g[group(l)] = g[group(l)] || []).push(l));
  const a = S.dataG ? (g[S.dataG] || []) : [];
  return `<h2>Customer data</h2><p class="sub">Every lead carries one badge, so the whole list splits itself into these groups. Open a group to see the people in it, and download it to run a campaign on them. Only the owner has this page.</p>
  <div class="segs">${Object.entries(GROUPS).map(([k, s]) => `<div class="seg"><h4>${s.t}</h4><div class="cnt">${(g[k] || []).length}</div><p>${s.d}</p>
  <div><button class="btn sm" data-act="grp" data-v="${k}">View list</button> <button class="btn sm" data-act="dl" data-v="${k}">Download</button></div></div>`).join('')}</div>
  ${S.dataG ? `<h3>${GROUPS[S.dataG].t}: ${a.length + (a.length === 1 ? ' person' : ' people')}</h3>${listHtml(a, 'Nobody in this group yet.')}` : ''}
  <h3>Bring in old leads</h3><div class="box"><p class="sub" style="margin-top:0">For the import file prepared from the old Excel sheet. Every lead in the file goes to the person chosen here. A mobile number that is already in the app is skipped.</p>
  <div class="filters" style="margin:0"><select id="im-who" aria-label="Give the leads to">${staff().filter(u => u.active).map(u => `<option value="${u.uid}">${esc(u.name)}</option>`).join('')}</select><input id="im-file" type="file" accept=".json,application/json" aria-label="Import file"><button class="btn gold" data-act="imGo">Bring in the leads</button></div><p class="hint" id="im-msg"></p></div>`;
}
async function importLeads(){
  if (!isOwner() || busy) return; const msg = t => { const e = $('#im-msg'); if (e) e.textContent = t; };
  const f = $('#im-file').files[0], u = S.users.find(x => x.uid === ($('#im-who') || {}).value);
  if (!f || !u) return msg('Please choose the person and the import file.');
  let rows; try { rows = JSON.parse(await f.text()); } catch (e) { return msg('This file cannot be read. Please use the import file as it was given.'); }
  if (!Array.isArray(rows) || !rows.length || !rows.every(r => r && r.n && /^\d{10}$/.test(r.m) && r.c)) return msg('This is not a Deeva import file.');
  busy = true; msg('Working. Please keep this page open.');
  try {
    const have = new Set((await B.db.getQuery('phones', [])).map(x => x.id)), cd = await B.db.get('counters/leads'); let n = cd.exists ? (cd.data.n || 0) : 0, skip = 0, done = 0, ops = [];
    const now = Date.now(), flush = async () => { if (ops.length) { await B.db.batch(ops); ops = []; } };
    for (const r of rows) {
      if (have.has(r.m)) { skip++; continue; } have.add(r.m); n++;
      const id = B.db.newId('leads'), o = ['na', 'cb', 'imp'].includes(r.o) ? r.o : '', log = {};
      if (o) log['k' + r.lc.toString(36) + n] = {at: r.lc, by: u.uid, name: u.name, out: o, note: String(r.nt || '').slice(0, 500)};
      ops.push({op: 'set', path: 'leads/' + id, data: {no: 'DL-' + String(n).padStart(5, '0'), name: String(r.n).slice(0, 80), mobile: r.m, wa: '', source: SRC_LIST.includes(r.s) ? r.s : 'Phone call', product: PRODUCTS.includes(r.p) ? r.p : 'Other', budget: Number(r.b) || 0,
        owner: u.uid, ownerName: u.name, stage: o === 'cb' || o === 'imp' ? 'contacted' : 'new', badge: ['low', 'med', 'high'].includes(r.bd) ? r.bd : 'low', created: r.c, createdBy: S.me.uid, createdByName: 'Old Excel sheet', firstNote: String(r.fn || '') + (o ? '' : ' ' + String(r.nt || '')),
        next: /^\d{4}-\d\d-\d\d$/.test(r.nx) ? r.nx : isoPlus(1), na: o === 'na' ? 1 : 0, resp: null, reason: '', value: 0, visited: false, review: '', okBy: '', okByName: '', log, imp: true, updatedAt: now}});
      ops.push({op: 'set', path: 'phones/' + r.m, data: {leadId: id, owner: u.uid, ownerName: u.name, name: String(r.n).slice(0, 80), at: now}});
      done++; if (ops.length >= 200) { await flush(); await B.db.set('counters/leads', {n}); msg('Working: ' + done + ' of ' + rows.length + ' done. Please keep this page open.'); }
    }
    await flush(); await B.db.set('counters/leads', {n}); busy = false;
    msg(pl(done, 'lead') + ' brought in for ' + u.name + '.' + (skip ? ' ' + skip + ' skipped because the number is already in the app.' : '')); toast(pl(done, 'lead') + ' brought in.');
  } catch (e) { busy = false; console.error(e); msg('Stopped part of the way: ' + (e && e.message ? e.message : 'error') + '. It is safe to press the button again; leads already brought in are skipped.'); }
}
function vPeople(){
  const us = S.users.slice().sort((a, b) => (a.at || 0) - (b.at || 0));
  return `<h2>Team</h2><p class="sub">Only the owner creates logins and decides each person's role. Sales see only their own leads. A manager sees the whole team's leads and reviews closed leads. Nobody except the owner can delete a lead or download a list.</p>
  <div class="filters"><button class="btn gold" data-act="newUser">+ Create login</button></div>
  <div class="tbl"><table><thead><tr><th>Name</th><th>Role</th><th>Login ID</th><th class="n">Leads</th><th>Status</th><th></th></tr></thead><tbody>
  ${us.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${u.role === 'owner' ? 'Owner' : `<select data-act="role" data-id="${u.uid}" aria-label="Role"><option value="manager" ${u.role === 'manager' ? 'selected' : ''}>Manager</option><option value="sales" ${u.role === 'sales' ? 'selected' : ''}>Sales</option></select>`}</td><td>${esc(u.loginId)}</td><td class="n">${S.leads.filter(l => l.owner === u.uid).length}</td><td>${u.active ? '<span class="chip ok">Active</span>' : '<span class="chip plain">Off</span>'}</td>
  <td>${u.role === 'owner' ? '' : `<button class="btn sm" data-act="toggle" data-id="${u.uid}">${u.active ? 'Turn off' : 'Turn on'}</button> <button class="btn sm" data-act="resetPw" data-id="${u.uid}">Set a new password</button>`}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function vMsgs(){
  return `<h2>Messages</h2><p class="sub">One WhatsApp message for every activity. After a call is saved, the matching message opens ready to send. Words in {curly brackets} are filled in for each lead: {name}, {executive}, {product}, {date}.</p>
  ${Object.entries(TPL).map(([k, t]) => `<div class="box"><div class="fld" style="margin-top:0"><label for="tp-${k}">${t.t}${S.tpl[k] != null ? ' (edited)' : ''}</label><textarea id="tp-${k}" rows="7">${esc(tplText(k))}</textarea></div>
  <div style="margin-top:8px;display:flex;gap:6px"><button class="btn sm gold" data-act="tplSave" data-v="${k}">Save</button>${S.tpl[k] != null ? ` <button class="btn sm" data-act="tplReset" data-v="${k}">Back to the original</button>` : ''}</div></div>`).join('')}`;
}

/* ---------- Ask: ready questions, answered from the app's own data (no AI, no cost) ---------- */
const lastTouch = l => l.logs.length ? l.logs[l.logs.length - 1].at : l.created;
const lastCallTxt = l => { const a = l.logs.filter(x => CALLK.includes(x.out)); return a.length ? fmt(a[a.length - 1].at) : 'Never called'; };
function askLeads(L){
  const boss = isBoss();
  return `<p class="sub"><b>${pl(L.length, 'lead')}</b>${L.length > 200 ? ' (first 200 shown)' : ''}</p><div class="tbl"><table><thead><tr><th>Lead</th>${boss ? '<th>Executive</th>' : ''}<th>Badge</th><th class="n">Days old</th><th class="n">Calls</th><th>Last call</th><th>Next follow-up</th><th>Last remark</th><th></th></tr></thead><tbody>
  ${L.slice(0, 200).map(l => `<tr><td><b>${esc(l.name)}</b><br><span class="meta">${esc(l.no)} · ${esc(l.source || '')}</span></td>${boss ? `<td>${esc(l.ownerName)}</td>` : ''}<td>${l.stage === 'won' ? 'Customer' : BADGE[l.badge] || ''}</td><td class="n">${age(l)}</td><td class="n">${calls(l)}</td><td>${lastCallTxt(l)}</td><td>${l.next && ACTIVE.includes(l.stage) ? fmtS(l.next) + (dStr(l.next) < 0 ? ' <span class="chip bad">late</span>' : '') : '-'}</td><td>${esc(lastNote(l))}${l.reason ? ' <span class="meta">(' + esc(l.reason) + ')</span>' : ''}</td><td><button class="btn sm" data-act="open" data-id="${l.id}">Open</button></td></tr>`).join('') || `<tr><td colspan="9">No lead matches. Nothing to worry about here.</td></tr>`}
  </tbody></table></div>`;
}
function askSales(L){
  const A = SALES.api;
  return `<p class="sub"><b>${pl(L.length, 'sale')}</b>, ${inr(L.reduce((t, x) => t + (Number(x.net) || 0), 0))} in all, ${inr(L.reduce((t, x) => t + A.bal(x), 0))} still to collect.</p><div class="tbl"><table><thead><tr><th>Date</th><th>Bill</th><th>Customer</th><th>Item</th><th>Executive</th><th class="n">Amount</th><th class="n">Balance</th><th>Delivery due</th></tr></thead><tbody>
  ${L.slice(0, 200).map(x => `<tr><td>${fmtS(x.day)}</td><td>${esc(x.no)}</td><td><b>${esc(x.name)}</b><br><span class="meta">${esc(x.mobile || '')}</span></td><td>${esc(x.cat)}</td><td>${esc(x.execName)}</td><td class="n">${inr(x.net)}</td><td class="n">${A.bal(x) ? inr(A.bal(x)) : 'Paid'}</td><td>${x.delivered ? 'Delivered' : x.edd ? fmtS(x.edd) + (x.edd < isoPlus(0) ? ' <span class="chip bad">late</span>' : '') : 'No date'}</td></tr>`).join('') || '<tr><td colspan="8">Nothing here.</td></tr>'}
  </tbody></table></div>`;
}
const actL = () => S.leads.filter(l => ACTIVE.includes(l.stage));
const ASK = [
  {k: 'today', who: 'all', q: 'Whom should I call today?', run: () => askLeads(actL().filter(l => l.next && dStr(l.next) <= 0).sort((a, b) => a.next < b.next ? -1 : 1))},
  {k: 'overdue', who: 'all', q: 'Which follow-ups are overdue?', run: () => askLeads(S.leads.filter(overdue).sort((a, b) => a.next < b.next ? -1 : 1))},
  {k: 'notconv', who: 'all', days: 1, q: 'Which leads have not converted in the last {d} days?', run: d => askLeads(actL().filter(l => age(l) >= d).sort((a, b) => a.created - b.created))},
  {k: 'nocall', who: 'all', q: 'Which leads have never been called?', run: () => askLeads(actL().filter(l => calls(l) === 0).sort((a, b) => a.created - b.created))},
  {k: 'noans', who: 'all', q: 'Which leads did not answer 3 or more times and were never spoken to?', run: () => askLeads(actL().filter(l => !connected(l) && l.logs.filter(x => x.out === 'na').length >= 3))},
  {k: 'idle', who: 'all', days: 1, q: 'Which Medium and High leads were not touched in the last {d} days?', run: d => askLeads(actL().filter(l => (l.badge === 'high' || l.badge === 'med') && dAt(lastTouch(l)) <= -d).sort((a, b) => lastTouch(a) - lastTouch(b)))},
  {k: 'visited', who: 'all', q: 'Who visited the store but has not bought yet?', run: () => askLeads(S.leads.filter(l => l.visited && l.stage !== 'won').sort((a, b) => lastTouch(b) - lastTouch(a)))},
  {k: 'dropped', who: 'all', days: 1, q: 'Who showed interest and then said Not interested in the last {d} days?', run: d => askLeads(S.leads.filter(l => (l.stage === 'lost' || l.badge === 'ni') && peakOf(l) >= 1 && dAt(l.updatedAt || lastTouch(l)) >= -d).sort((a, b) => lastTouch(b) - lastTouch(a)))},
  {k: 'me', who: 'team', q: 'How am I doing: points, sales, incentive and target?', run: () => pointsCard(S.me) + SALES.mine(S.me)},
  {k: 'nowork', who: 'boss', q: 'Who worked on how many leads today, and who did nothing?', run: () => pointsTable()},
  {k: 'overby', who: 'boss', q: 'Who has the most overdue follow-ups?', run: () => { const r = staff().map(u => { const L = S.leads.filter(l => l.owner === u.uid && overdue(l)); return {u, n: L.length, old: L.length ? Math.max(...L.map(l => -dStr(l.next))) : 0}; }).sort((a, b) => b.n - a.n);
    return `<div class="tbl"><table><thead><tr><th>Name</th><th class="n">Overdue follow-ups</th><th class="n">Oldest one is late by (days)</th></tr></thead><tbody>${r.map(x => `<tr><td><b>${esc(x.u.name)}</b></td><td class="n">${x.n}</td><td class="n">${x.old || '-'}</td></tr>`).join('') || '<tr><td colspan="3">No team members yet.</td></tr>'}</tbody></table></div>`; }},
  {k: 'deliver', who: 'boss', q: 'Which orders are still to be delivered?', run: () => askSales(S.sales.filter(x => !x.delivered && !SALES.api.returned(x)).sort((a, b) => (a.edd || '9') < (b.edd || '9') ? -1 : 1))},
  {k: 'balance', who: 'boss', q: 'Which customers still have a balance to pay?', run: () => askSales(S.sales.filter(x => SALES.api.bal(x) > 0).sort((a, b) => SALES.api.bal(b) - SALES.api.bal(a)))},
  {k: 'source', who: 'boss', days: 1, q: 'Where did the leads of the last {d} days come from, and how many bought?', run: d => { const L = S.leads.filter(l => age(l) <= d), r = SRC_LIST.map(s => { const a = L.filter(l => l.source === s); return {s, n: a.length, sp: a.filter(connected).length, v: a.filter(l => l.visited).length, w: a.filter(l => l.stage === 'won').length}; }).filter(x => x.n).sort((a, b) => b.n - a.n);
    return `<p class="sub"><b>${pl(L.length, 'lead')}</b> entered.</p><div class="tbl"><table><thead><tr><th>Source</th><th class="n">Leads</th><th class="n">Spoken to</th><th class="n">Visited</th><th class="n">Bought</th></tr></thead><tbody>${r.map(x => `<tr><td>${esc(x.s)}</td><td class="n">${x.n}</td><td class="n">${x.sp}</td><td class="n">${x.v}</td><td class="n">${x.w}</td></tr>`).join('') || '<tr><td colspan="5">No leads in this period.</td></tr>'}</tbody></table></div>`; }},
  {k: 'month', who: 'owner', q: 'How is this month: sales, expenses and profit?', run: () => { const ym = isoPlus(0).slice(0, 7), M = S.sales.filter(x => x.ym === ym && !SALES.api.returned(x)), A = SALES.api.agg(M), c = M.filter(x => S.costs[x.id] != null), gp = c.reduce((t, x) => t + (Number(x.net) || 0) - (Number(S.costs[x.id]) || 0), 0), ex = S.exp.filter(e => e.ym === ym && e.kind !== 'in').reduce((t, e) => t + (Number(e.amt) || 0), 0), sg = n => (n < 0 ? '-' : '') + inr(Math.abs(n));
    return `<div class="kpis"><div class="kpi ok"><b>${inr(A.amt)}</b><span>Sales this month (${pl(A.n, 'bill')})</span></div><div class="kpi"><b>${Math.round(A.ct * 100) / 100} ct</b><span>Diamond weight sold</span></div><div class="kpi bad"><b>${inr(ex)}</b><span>Expenses</span></div><div class="kpi"><b>${sg(gp)}</b><span>Gross profit (cost entered on ${c.length} of ${A.n} bills)</span></div><div class="kpi ${gp - ex < 0 ? 'bad' : 'ok'}"><b>${sg(gp - ex)}</b><span>Net after expenses</span></div></div>`; }},
  {k: 'inc', who: 'owner', q: 'How much incentive is to be paid this month, and to whom?', run: () => { const ym = isoPlus(0).slice(0, 7), M = S.sales.filter(x => x.ym === ym), sm = S.sm; S.sm = ym; const r = staff().map(u => ({u, i: SALES.api.incOf(u.uid, M)}));
    const h = `<div class="tbl"><table><thead><tr><th>Person</th><th class="n">Own carats</th><th class="n">Team carats</th><th class="n">Incentive</th><th>Status</th></tr></thead><tbody>${r.map(x => `<tr><td><b>${esc(x.u.name)}</b></td><td class="n">${Math.round(x.i.own * 100) / 100}</td><td class="n">${Math.round(x.i.team * 100) / 100}</td><td class="n">${inr(x.i.amt)}</td><td>${SALES.api.incStatus(ym, x.u.uid, x.i.amt)}</td></tr>`).join('') || '<tr><td colspan="5">No team members yet.</td></tr>'}</tbody></table></div><p class="hint">To mark an incentive as paid, open the Sales tab.</p>`; S.sm = sm; return h; }},
  {k: 'once', who: 'owner', days: 1, q: 'Which one-time buyers have not come back for more than {d} days?', run: d => { const L = SALES.api.buyerList().filter(b => b.n === 1 && dStr(b.last) <= -d).sort((a, b) => a.last < b.last ? -1 : 1);
    return `<p class="sub"><b>${pl(L.length, 'customer')}</b>. The full list can be downloaded from the Sales tab.</p><div class="tbl"><table><thead><tr><th>Customer</th><th>City</th><th>Bought</th><th class="n">Amount</th><th>Last purchase</th></tr></thead><tbody>${L.slice(0, 200).map(b => `<tr><td><b>${esc(b.name)}</b><br><span class="meta">${esc(b.mobile || '')}</span></td><td>${esc(b.city || '')}</td><td>${esc(b.a[0].cat)}</td><td class="n">${inr(b.amt)}</td><td>${fmtS(b.last)}</td></tr>`).join('') || '<tr><td colspan="5">No such customer.</td></tr>'}</tbody></table></div>`; }}
];
function vAsk(){
  const mine = ASK.filter(x => x.who === 'all' || (x.who === 'team' && !isOwner()) || (x.who === 'boss' && isBoss()) || (x.who === 'owner' && isOwner()));
  const d = S.askD || 30, cur = mine.find(x => x.k === S.askQ), txt = x => x.q.replace('{d}', d);
  return `<h2>Ask</h2><p class="sub">Choose a question. The answer is made at once from the entries in this app${isBoss() ? '' : ', from your own leads only'}.</p>
  <div class="filters"><label for="askD" class="meta">Number of days, for the questions that use it</label> <select id="askD">${[7, 15, 30, 60, 90].map(n => `<option value="${n}" ${d === n ? 'selected' : ''}>${n} days</option>`).join('')}</select></div>
  <div class="filters" style="align-items:stretch">${mine.map(x => `<button class="btn${cur === x ? ' gold' : ''}" data-act="ask" data-v="${x.k}" style="text-align:left;white-space:normal">${esc(txt(x))}</button>`).join('')}</div>
  ${cur ? `<div class="box" style="background:var(--gold-soft)"><span class="meta">You asked</span><br><b>${esc(txt(cur))}</b></div><div id="askA">${cur.run(d)}</div>` : '<div class="box">The answer will appear here.</div>'}`;
}

/* ---------- modals ---------- */
const lead = () => M && S.leads.find(l => l.id === M.id);
function drawModal(){
  const el = $('#modal');
  if (!M) { el.innerHTML = ''; return; }
  const wrap = (label, inner, narrow) => `<div class="ov" data-act="close-ov"><div class="md" role="dialog" aria-modal="true" aria-label="${label}"${narrow ? ' style="max-width:480px"' : ''}>${inner}</div></div>`;
  const X = `<button class="x" data-act="close" aria-label="Close">×</button>`;
  if (M.kind === 'sale') { const h = SALES.modalHtml(M); if (h == null) { M = null; el.innerHTML = ''; return; } el.innerHTML = wrap('Sale', h); return; }
  if (M.kind === 'new') {
    el.innerHTML = wrap('New lead', `<header><h2>New lead</h2>${X}</header>
    <p class="sub">Enter every enquiry here, wherever it came from. It starts with the badge Low.</p>
    <div class="fld"><label for="nName">Name</label><input id="nName" autocomplete="off"></div>
    <div class="fld"><label for="nMob">Mobile (10 digits)</label><input id="nMob" inputmode="numeric" autocomplete="off" placeholder="Type or paste the number"></div>
    <div class="fld"><label for="nCity">City</label><input id="nCity" list="cityList" autocomplete="off" placeholder="Choose or type"><datalist id="cityList">${CITIES.map(x => `<option value="${x}">`).join('')}</datalist></div>
    <div class="grid2" style="gap:10px"><div class="fld"><label for="nSrc">Source</label><select id="nSrc">${SRC_LIST.map(s => `<option>${s}</option>`).join('')}</select></div>
    <div class="fld"><label for="nProd">Requirement</label><select id="nProd">${PRODUCTS.map(s => `<option>${s}</option>`).join('')}</select></div></div>
    <div class="grid2" style="gap:10px"><div class="fld"><label for="nBud">Budget (₹, optional)</label><input id="nBud" type="number" min="0"></div>
    <div class="fld"><label for="nOwn">Handled by</label>${isBoss() ? `<select id="nOwn">${S.me.role === 'manager' ? `<option value="${S.me.uid}">${esc(S.me.name)}</option>` : ''}${staff().filter(u => u.active && u.uid !== S.me.uid).map(u => `<option value="${u.uid}">${esc(u.name)}</option>`).join('')}</select>` : `<input id="nOwnName" value="${esc(S.me.name)}" disabled>`}</div></div>
    <p class="hint">Only enter the lead here. After calling, open the lead and save the call result with the remark, so that the call is counted.</p>
    <p class="hint bad" id="nErr"></p>
    <button class="btn gold" data-act="saveNew">Add lead</button>`, true);
    $('#nName').focus(); return;
  }
  if (M.kind === 'account') {
    el.innerHTML = wrap('My account', `<header><h2>${esc(S.me.name)}</h2>${X}</header>
    <div class="facts"><span>${ROLES[S.me.role]}</span><span>Login ID <b>${esc(S.me.loginId)}</b></span></div>
    <h3>Change my password</h3>
    <div class="fld"><label for="pCur">Current password</label><input id="pCur" type="password" autocomplete="current-password"></div>
    <div class="fld"><label for="pNew">New password (at least 6 characters)</label><input id="pNew" type="password" autocomplete="new-password"></div>
    <p class="hint bad" id="pErr"></p>
    <button class="btn" data-act="pwSave">Change password</button>
    <h3>Sign out</h3><button class="btn gold" data-act="signOut">Sign out</button>`, true); return;
  }
  if (M.kind === 'user') {
    const u = M.id && S.users.find(x => x.uid === M.id);
    el.innerHTML = wrap('Login', `<header><h2>${u ? 'New password for ' + esc(u.name) : 'Create login'}</h2>${X}</header>
    ${u ? `<p class="sub">Login ID stays <b>${esc(u.loginId)}</b>. Give the new password to ${esc(u.name)}.</p>` : `
    <div class="fld"><label for="uName">Name</label><input id="uName" autocomplete="off"></div>
    <div class="fld"><label for="uRole">Role</label><select id="uRole"><option value="sales">Sales: only their own leads</option><option value="manager">Manager: the whole team's leads and Review</option></select></div>
    <div class="fld"><label for="uId">Login ID (small letters and numbers, no spaces)</label><input id="uId" autocapitalize="none" autocorrect="off" autocomplete="off"></div>`}
    <div class="fld"><label for="uPw">Password (at least 6 characters)</label><input id="uPw" autocapitalize="none" autocorrect="off" autocomplete="off"></div>
    <p class="hint bad" id="uErr"></p>
    <button class="btn gold" data-act="${u ? 'pwReset' : 'saveUser'}">${u ? 'Set password' : 'Create login'}</button>`, true); return;
  }
  const l = lead();
  if (!l) { el.innerHTML = ''; if (M.kind !== 'wa') M = null; return; }       /* a lead just added arrives a moment later */
  if (M.kind === 'wa') {
    el.innerHTML = wrap('WhatsApp message', `<header><h2>Send a WhatsApp message</h2>${X}</header>
    <p class="sub">Saved. This is the message for "${esc(TPL[M.tpl].t)}" to ${esc(l.name)} (${esc(l.mobile)}). You may change the wording before sending.</p>
    <div class="fld"><label for="waTxt">Message</label><textarea id="waTxt" rows="11">${esc(fill(M.tpl, l, M.date))}</textarea></div>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn gold" data-act="waOpen">Open WhatsApp chat</button><button class="btn" data-act="waCopy">Copy message</button><button class="btn" data-act="close">Not now</button></div>`, true); return;
  }
  const active = ACTIVE.includes(l.stage), o = OUT[form.out];
  const needDate = o && !o.close && !(form.out === 'na' && l.na >= 5);
  const ok = o && (form.out === 'won' ? Number(form.value) > 0 : form.out === 'lost' ? !!form.reason : needDate ? !!form.date : true);
  let right;
  if (form.mode === 'edit') right = `<h3 style="margin-top:0">Edit details</h3>
    <div class="fld"><label for="eName">Name</label><input id="eName" value="${esc(l.name)}"></div>
    <div class="fld"><label for="eProd">Requirement</label><select id="eProd">${PRODUCTS.concat(PRODUCTS.includes(l.product) ? [] : [l.product]).map(s => `<option ${s === l.product ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
    <div class="fld"><label for="eCity">City</label><input id="eCity" list="cityList2" value="${esc(l.city || '')}" autocomplete="off"><datalist id="cityList2">${CITIES.map(x => `<option value="${x}">`).join('')}</datalist></div>
    <div class="fld"><label for="eBud">Budget (₹)</label><input id="eBud" type="number" min="0" value="${l.budget || ''}"></div>
    <div class="fld"><label for="eSrc">Source</label><select id="eSrc">${SRC_LIST.concat(SRC_LIST.includes(l.source) ? [] : [l.source]).map(s => `<option ${s === l.source ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
    <div class="fld"><label for="eWa">Number on WhatsApp?</label><select id="eWa"><option value="">Not checked</option><option value="yes" ${l.wa === 'yes' ? 'selected' : ''}>Yes</option><option value="no" ${l.wa === 'no' ? 'selected' : ''}>No</option></select></div>
    <p class="hint">The change is recorded in the ledger. The mobile number cannot be changed, and a lead cannot be deleted here.</p>
    <button class="btn gold" data-act="eSave">Save changes</button> <button class="btn" data-act="mode" data-v="">Cancel</button>`;
  else if (form.mode === 'del') right = `<h3 style="margin-top:0">Delete this lead</h3><p>This removes ${esc(l.name)} and the full ledger from the system. Only the owner can do this, and it cannot be undone.</p>
    <div class="fld"><label for="dReason">Reason (required)</label><input id="dReason" placeholder="For example: duplicate entry"></div>
    <p class="hint bad" id="dErr"></p>
    <button class="btn gold" data-act="dGo">Delete lead</button> <button class="btn" data-act="mode" data-v="">Cancel</button>`;
  else right = `${active && canEdit(l) ? `<h3 style="margin-top:0">What happened on this call?</h3>
      <div class="outs">${Object.entries(OUT).map(([k, v]) => `<button class="pill" data-act="out" data-v="${k}" aria-pressed="${form.out === k}">${v.t}${v.badge ? ` <small>→ ${BADGE[v.badge]}</small>` : ''}</button>`).join('')}</div>
      ${form.out === 'won' ? `<div class="fld"><label for="fValue">Bill amount (₹)</label><input id="fValue" type="number" min="0" value="${esc(form.value)}"></div>` : ''}
      ${form.out === 'lost' ? `<div class="fld"><label for="fReason">Reason (required)</label><select id="fReason"><option value="">Please choose</option>${REASONS.map(r => `<option ${form.reason === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>` : ''}
      ${needDate ? `<div class="fld"><label for="fDate">${form.out === 'vb' ? 'Visit date' : form.out === 'later' ? 'Ask again on' : 'Next follow-up date'} (required)</label><input id="fDate" type="date" min="${isoPlus(0)}" value="${form.date}"></div>` : ''}
      ${o ? `<div class="fld"><label for="fNote">Remark</label><textarea id="fNote" rows="2" placeholder="What the customer said">${esc(form.note)}</textarea></div>` : ''}
      ${o && o.badge && RANK[o.badge] > (RANK[l.badge] ?? -1) ? `<p class="hint">Saving this moves the badge from ${BADGE[l.badge]} to ${BADGE[o.badge]}.</p>` : ''}
      ${form.out === 'na' && l.na >= 5 ? `<p class="hint bad">This is the 6th call with no answer. On saving, the lead moves to No response and leaves the daily calling list. It is not deleted, and the manager will review it.</p>` : ''}
      <p class="hint ${o && !ok ? 'bad' : ''}">${!o ? 'Please choose one result.' : ok ? '' : 'Please fill the required field to save.'}</p>
      <button class="btn gold" data-act="saveLog" ${ok ? '' : 'disabled'}>Save</button>`
      : `<h3 style="margin-top:0">Status</h3><p>${l.stage === 'won' ? `Sale closed: <b>${inr(l.value)}</b>. Now in Customers.` : l.stage === 'lost' ? `Not interested. Reason: <b>${esc(l.reason)}</b>.` : l.stage === 'junk' ? `Marked as junk. It is out of the calling list.` : l.stage === 'pool' ? `Called 6 times with no answer.` : `Handled by ${esc(l.ownerName)}.`}</p>
        ${['lost','pool','junk'].includes(l.stage) && canEdit(l) ? `<button class="btn" data-act="reopen">Send back to calling</button>` : ''}`}
      <h3>WhatsApp</h3>
      <div class="fld" style="margin-top:0"><label for="waTpl">Message</label><select id="waTpl">${Object.entries(TPL).map(([k, t]) => `<option value="${k}" ${k === (form.tpl || 'follow') ? 'selected' : ''}>${t.t}</option>`).join('')}</select></div>
      <textarea id="waTxt" rows="7" style="width:100%;margin-top:8px;background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:8px 10px" aria-label="WhatsApp message text">${esc(fill(form.tpl || 'follow', l))}</textarea>
      <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm gold" data-act="waOpen">Open WhatsApp chat</button><button class="btn sm" data-act="waCopy">Copy message</button></div>`;
  el.innerHTML = wrap('Lead ledger', `<header><div><h2>${esc(l.name)}</h2>
    <div class="facts"><span>${esc(l.no)}</span><span>Mobile <b>${esc(l.mobile)}</b>${l.wa ? ` (WhatsApp: ${l.wa})` : ''}</span><span>${esc(l.source)}</span><span>${esc(l.product)}${l.budget ? ' · ' + inr(l.budget) : ''}</span></div></div>${X}</header>
  <div class="facts">${badgeChip(l)} ${stageChip(l)} ${dueChip(l)} <span><b>${calls(l)}</b> calls</span>${l.city ? `<span>City <b>${esc(l.city)}</b></span>` : ''}<span>Entered <b>${fmt(l.created)}, ${tm(l.created)}</b> (${pl(age(l), 'day')} ago)</span>
    <span>First call: <b>${l.resp != null ? 'after ' + dur(l.resp) : worked(l) ? 'done' : 'pending'}</b></span></div>
  <div class="tools">
    ${canEdit(l) && l.stage !== 'won' ? `<label class="meta" for="badgeSel">Badge</label><select id="badgeSel">${['low','med','high','ni'].concat(l.badge === 'junk' ? ['junk'] : []).map(b => `<option value="${b}" ${l.badge === b ? 'selected' : ''}>${BADGE[b]}</option>`).join('')}</select>` : ''}
    ${isBoss() && active ? `<label class="meta" for="reassign">Handled by</label><select id="reassign">${staff().filter(u => u.active || u.uid === l.owner).map(u => `<option value="${u.uid}" ${u.uid === l.owner ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : `<span class="meta">Handled by <b>${esc(l.ownerName)}</b></span>`}
    ${canEdit(l) ? `<button class="btn sm" data-act="mode" data-v="edit">Edit details</button>` : ''}
    ${isOwner() ? `<button class="btn sm" data-act="mode" data-v="del">Delete</button>` : ''}
  </div>
  <div class="grid2">
    <div><h3 style="margin-top:0">Ledger</h3>
      <ul class="tl">${l.logs.slice().reverse().map(x => `<li><div class="when">${fmt(x.at)}, ${tm(x.at)} · ${esc(x.name)}</div><div class="what">${ot(x.out)}</div><div class="nt">${esc(x.note)}</div></li>`).join('')}
      <li><div class="when">${fmt(l.created)}, ${tm(l.created)} · ${esc(l.createdByName || '')}</div><div class="what">Lead entered: ${esc(l.source)}</div><div class="nt">${esc(l.firstNote || '')}</div></li></ul></div>
    <div>${right}</div>
  </div>`);
}
function openLead(id){ M = {kind: 'lead', id}; form = {out:'', date:'', note:'', value:'', reason:'', mode:'', tpl:''}; drawModal(); }
function closeModal(){ M = null; drawModal(); }

/* ---------- writes ---------- */
const logEntry = (out, note) => ({at: Date.now(), by: S.me.uid, name: S.me.name, out, note: note || ''});
const key = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const upd = (l, data, entry) => { const d = Object.assign({updatedAt: Date.now()}, data); if (entry) d.log = {[key()]: entry}; return B.db.update('leads/' + l.id, d); };

async function saveNew(){
  if (busy) return;
  const name = $('#nName').value.trim(), mob = mobOf($('#nMob').value);
  const err = t => { $('#nErr').textContent = t; };
  if (!name || mob.length !== 10) return err('Please enter the name and a 10-digit mobile number.');
  let ownerId = S.me.uid, ownerName = S.me.name;
  if (isBoss()) { const sel = $('#nOwn'); if (!sel || !sel.value) return err('Please create a Sales or Manager login first, under Team.'); ownerId = sel.value; ownerName = ownerId === S.me.uid ? S.me.name : S.users.find(u => u.uid === ownerId).name; }
  busy = true;
  try {
    const ex = await B.db.get('phones/' + mob);
    if (ex.exists) { busy = false; return err('This number is already with ' + ex.data.ownerName + ' (' + ex.data.name + '). It cannot be added again.'); }
    const id = B.db.newId('leads'), now = Date.now();
    await B.db.counterTx('counters/leads', n => [
      {path: 'leads/' + id, data: {no: 'DL-' + String(n).padStart(5, '0'), name, mobile: mob, wa: '', source: $('#nSrc').value, product: $('#nProd').value, city: $('#nCity').value.trim(), budget: Number($('#nBud').value) || 0,
        owner: ownerId, ownerName, stage: 'new', badge: 'low', created: now, createdBy: S.me.uid, createdByName: S.me.name, firstNote: '', next: isoPlus(0), na: 0, resp: null,
        reason: '', value: 0, visited: false, review: '', okBy: '', okByName: '', log: {}, updatedAt: now}},
      {path: 'phones/' + mob, data: {leadId: id, owner: ownerId, ownerName, name, at: now}}
    ]);
    busy = false; S.tab = 'today'; M = {kind: 'wa', id, tpl: 'new'}; render(); drawModal();
    toast('Lead added with the badge Low. It is at the top of today\'s calling list.');
  } catch (e) { fail(e); }
}
async function saveLog(){
  const l = lead(), o = OUT[form.out]; if (!l || !o || busy) return; busy = true;
  const d = {}, out = form.out;
  if (l.resp == null && !worked(l)) d.resp = officeMin(l.created, Date.now());
  let msg = 'Saved.';
  if (out === 'na') { d.na = (l.na || 0) + 1; if (d.na >= 6) { d.stage = 'pool'; d.next = ''; d.review = isOwner() ? 'ok' : 'pending'; msg = 'Called 6 times. The lead has moved to No response and goes for review.'; } else { d.next = form.date; msg = 'Saved. The next call will appear on ' + fmtS(d.next) + '.'; } }
  else if (out === 'won') { d.stage = 'won'; d.value = Number(form.value); d.next = ''; msg = l.name + ' is now in Customers.'; }
  else if (out === 'junk') { d.stage = 'junk'; d.badge = 'junk'; d.reason = 'Junk'; d.next = ''; d.review = isOwner() ? 'ok' : 'pending'; msg = 'Moved to Junk. It will not come up for calling again.'; }
  else if (out === 'lost') { d.stage = 'lost'; d.badge = 'ni'; d.reason = form.reason; d.next = ''; d.review = isOwner() ? 'ok' : 'pending'; msg = 'Badge set to Not interested. It goes for review.'; }
  else { d.na = 0; d.stage = o.stage; if (out === 'vd') d.visited = true; d.next = form.date; msg = 'Saved. Next follow-up on ' + fmtS(d.next) + '.';
    if (o.badge && RANK[o.badge] > (RANK[l.badge] ?? -1)) { d.badge = o.badge; msg = 'Saved. Badge is now ' + BADGE[o.badge] + '. Next follow-up on ' + fmtS(d.next) + '.'; } }
  if (d.review === 'ok') { d.okBy = S.me.uid; d.okByName = S.me.name; }
  const note = out === 'lost' ? form.reason + (form.note ? ' · ' + form.note : '') : form.note;
  try { await upd(l, d, logEntry(out, note)); busy = false; M = TPL_FOR[out] ? {kind: 'wa', id: l.id, tpl: TPL_FOR[out], date: d.next ? fmtS(d.next) : ''} : null; render(); drawModal(); toast(msg); } catch (e) { fail(e); }
}
async function act1(fn, okMsg){ if (busy) return; busy = true; try { await fn(); busy = false; if (okMsg) toast(okMsg); } catch (e) { fail(e); } }
function csvOf(a){
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  return ['Lead no,Name,Mobile,City,Badge,Stage,Requirement,Budget,Source,Handled by,Entered on,Next follow-up,Calls,Last remark,Reason,Bill'].concat(a.map(l => [l.no, l.name, l.mobile, l.city || '', l.stage === 'won' ? 'Customer' : BADGE[l.badge], STAGES[l.stage], l.product, l.budget || '', l.source, l.ownerName, iso(l.created), l.next || '', calls(l), (last(l) || {}).note || '', l.reason || '', l.value || ''].map(q).join(','))).join('\r\n');
}
function download(name, text){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], {type: 'text/csv'})); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
const synth = id => id + '-' + Math.random().toString(36).slice(2, 8) + '@' + (B.projectId || 'deeva-crm') + '.firebaseapp.com';
const authMsg = e => ({'auth/weak-password': 'The password needs at least 6 characters.', 'auth/email-already-in-use': 'This e-mail or Login ID is already in use.', 'auth/invalid-email': 'Please enter a valid e-mail address.', 'auth/invalid-credential': 'The Login ID or password is not correct.', 'auth/wrong-password': 'The password is not correct.', 'auth/user-not-found': 'The Login ID or password is not correct.', 'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.', 'auth/network-request-failed': 'No internet connection. Please try again.'}[e && e.code] || 'Something went wrong. Please try again.');

/* ---------- screens before sign-in ---------- */
function gate(html){ $('#app').innerHTML = `<div class="band"><div class="wrap top"><div class="logo"><img alt="Deeva Lab Grown Diamond" src="icons/wordmark.png"><small>CRM</small></div></div></div><div class="wrap"><main style="max-width:420px">${html}</main></div><div id="toast" class="toast" hidden></div>`; }
function renderGate(){
  if (S.phase === 'loading') return gate('<p class="sub">Loading…</p>');
  if (S.phase === 'setup') return gate(`<h2>First setup</h2><p class="sub">This is done once. The person who completes it becomes the owner, with full control. Everyone else gets a login from the owner.</p>
    <div class="fld"><label for="sName">Your name</label><input id="sName" value="Mayuresh Sisodiya"></div>
    <div class="fld"><label for="sEmail">Your e-mail (this is your Login ID)</label><input id="sEmail" type="email" autocapitalize="none" autocomplete="username"></div>
    <div class="fld"><label for="sPw">Password (at least 6 characters)</label><input id="sPw" type="password" autocomplete="new-password"></div>
    <p class="hint bad" id="gErr"></p><button class="btn gold" data-act="setup">Create the owner account</button>`);
  if (S.phase === 'blocked') return gate(`<h2>This login is turned off</h2><p class="sub">Please ask the owner to turn it on.</p><button class="btn" data-act="signOut">Sign out</button>`);
  gate(`<h2>Sign in</h2><p class="sub">Use the Login ID and password given to you by the owner.</p>
    <div class="fld"><label for="lId">Login ID</label><input id="lId" autocapitalize="none" autocorrect="off" autocomplete="username"></div>
    <div class="fld"><label for="lPw">Password</label><input id="lPw" type="password" autocapitalize="none" autocomplete="current-password"></div>
    <p class="hint bad" id="gErr"></p><button class="btn gold" data-act="signIn">Sign in</button> <button class="btn" data-act="pwEye">Show password</button>`);
}
async function doSignIn(){
  if (busy) return; const id = $('#lId').value.trim().toLowerCase(), pw = $('#lPw').value; const err = t => { $('#gErr').textContent = t; };
  if (!id || !pw) return err('Please enter the Login ID and the password.');
  busy = true;
  try { let email = id; if (!id.includes('@')) { const l = await B.db.get('logins/' + id); if (!l.exists) { busy = false; return err('The Login ID or password is not correct.'); } email = l.data.email; }
    await B.auth.signIn(email, pw); busy = false;
  } catch (e) { busy = false; err(authMsg(e)); }
}
async function doSetup(){
  if (busy) return; const name = $('#sName').value.trim(), email = $('#sEmail').value.trim().toLowerCase(), pw = $('#sPw').value; const err = t => { $('#gErr').textContent = t; };
  if (!name || !email || pw.length < 6) return err('Please enter your name, e-mail and a password of at least 6 characters.');
  busy = true;
  try { const u = await B.auth.signUpSelf(email, pw);
    await B.db.batch([{op: 'set', path: 'users/' + u.uid, data: {name, role: 'owner', loginId: email, active: true, at: Date.now()}}, {op: 'set', path: 'config/admin', data: {uid: u.uid, at: Date.now()}}]);
    busy = false;
  } catch (e) { busy = false; err(authMsg(e)); }
}

/* ---------- main shell ---------- */
function render(){
  if (!S.me || S.phase !== 'in') return renderGate();
  if (!$('#view')) $('#app').innerHTML = `<div class="band"><div class="wrap top"><div class="logo"><img alt="Deeva Lab Grown Diamond" src="icons/wordmark.png"><small>CRM</small></div>
    <div class="who"><button class="btn" id="acctBtn" data-act="account" style="background:transparent;color:var(--brand-fg);border-color:rgba(246,238,220,.4)"></button><button class="btn gold" data-act="new">+ New lead</button></div></div></div>
    <div class="wrap"><div class="tabs" role="tablist" id="tabs"></div><main id="view"></main></div><div id="modal"></div><div id="toast" class="toast" hidden></div>`;
  $('#acctBtn').textContent = S.me.name + ' · ' + ROLES[S.me.role];
  const pn = S.leads.filter(l => l.review === 'pending').length;
  const tabs = [['today','Today'],['leads','Leads'],['cust','Customers'],['ask','Ask']].concat(isOwner() ? [['team','Team report']] : [['mine','My report']], isBoss() ? [['sales','Sales'],['exp','Expenses'],['review','Review (' + pn + ')']] : [], isOwner() ? [['data','Customer data'],['people','Team'],['msgs','Messages']] : []);
  if (!tabs.some(t => t[0] === S.tab)) S.tab = 'today';
  $('#tabs').innerHTML = tabs.map(([k, t]) => `<button class="tab" role="tab" data-act="tab" data-v="${k}" aria-selected="${S.tab === k}">${t}</button>`).join('');
  const ae = document.activeElement, keep = ae && ae.id === 'q' ? ae.selectionStart : null;
  const typing = ae && ae.id && (ae.id.startsWith('tp-') || ae.id.startsWith('tg-') || ae.id.startsWith('ex-') || ae.id.startsWith('im-'));
  if (!typing) $('#view').innerHTML = {today: vToday, leads: vLeads, cust: vCust, team: vTeam, mine: () => vPerson(S.me, true), review: vReview, ask: vAsk, sales: SALES.view, exp: SALES.expView, data: vData, people: vPeople, msgs: vMsgs}[S.tab]();
  if (keep != null && $('#q')) { $('#q').focus(); $('#q').setSelectionRange(keep, keep); }
}
function stopWatch(){ unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; }
function startWatch(){
  stopWatch();
  const boss = isBoss();
  unsubs.push(B.db.watchQuery('leads', boss ? [] : [['owner', '==', S.me.uid]], list => { S.leads = list.map(x => norm(x.id, x.data)); render(); if (M && M.kind === 'wa' && !document.querySelector('#modal .md')) drawModal(); }, fail));
  if (boss) unsubs.push(B.db.watchQuery('users', [], list => { S.users = list.map(x => Object.assign({uid: x.id}, x.data)); render(); }, fail));
  SALES.watch(unsubs);
  unsubs.push(B.db.watchDoc('config/templates', d => { S.tpl = (d.exists && d.data.tpl) || {}; if (S.tab === 'msgs') render(); }, () => {}));
}
let meUnsub = null, watchRole = '';
B.auth.onChange(async u => {
  S.auth = u; stopWatch(); if (meUnsub) { meUnsub(); meUnsub = null; } S.me = null; S.leads = []; S.users = []; watchRole = ''; M = null; S.q = ''; S.badgeF = 'all'; S.whoF = 'all'; S.teamWho = 'all'; S.dataG = ''; S.askQ = ''; S.tdView = 'today'; S.tdDate = ''; S.wkDay = ''; S.wkF = ''; SALES.reset();
  $('#app').innerHTML = '';
  if (!u) { S.phase = 'loading'; render(); try { const a = await B.db.get('config/admin'); S.phase = a.exists ? 'login' : 'setup'; } catch (e) { S.phase = 'login'; } return render(); }
  S.phase = 'loading'; render();
  meUnsub = B.db.watchDoc('users/' + u.uid, d => {
    if (!d.exists) { S.me = null; S.phase = 'loading'; return render(); }       /* first setup: the user doc arrives a moment later */
    S.me = Object.assign({uid: u.uid}, d.data);
    if (!S.me.active) { S.phase = 'blocked'; stopWatch(); watchRole = ''; $('#app').innerHTML = ''; return render(); }
    S.phase = 'in';
    if (watchRole !== S.me.role) { watchRole = S.me.role; $('#app').innerHTML = ''; S.tab = isOwner() ? 'team' : 'today'; startWatch(); }
    render();
  }, () => {});
});

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, v = t.dataset.v, id = t.dataset.id;
  if (a.startsWith('s-')) return SALES.click(a, v, id, t);
  if (a === 'close-ov') { if (e.target === t) closeModal(); return; }
  if (a === 'close') return closeModal();
  if (a === 'signIn') return doSignIn();
  if (a === 'setup') return doSetup();
  if (a === 'pwEye') { const p = $('#lPw'); p.type = p.type === 'password' ? 'text' : 'password'; t.textContent = p.type === 'password' ? 'Show password' : 'Hide password'; return; }
  if (a === 'signOut') { M = null; return B.auth.signOut(); }
  if (a === 'tab') { S.tab = v; return render(); }
  if (a === 'open') return openLead(id);
  if (a === 'new') { M = {kind: 'new'}; return drawModal(); }
  if (a === 'account') { M = {kind: 'account'}; return drawModal(); }
  if (a === 'bf') { S.badgeF = v; return render(); }
  if (a === 'wkF') { S.wkF = v; return render(); }
  if (a === 'tdDone') { S.tdView = 'done'; S.wkDay = ''; S.wkF = v || ''; render(); return scrollTo(0, 0); }
  if (a === 'tdDay') { if (v) { S.tdView = 'date'; S.tdDate = v; } else S.tdView = 'today'; return render(); }
  if (a === 'ask') { S.askQ = v; return render(); }
  if (a === 'person') { S.teamWho = v; render(); return scrollTo(0, 0); }
  if (a === 'grp') { S.dataG = v; return render(); }
  if (a === 'imGo') return importLeads();
  if (a === 'dl') { if (!isOwner()) return; const list = v === 'all' ? S.leads : S.leads.filter(l => group(l) === v); download('Deeva-leads-' + (v === 'all' ? 'all' : GROUPS[v].t.replace(/ /g, '-')) + '-' + isoPlus(0) + '.csv', csvOf(list)); return toast('Downloaded ' + list.length + (list.length === 1 ? ' lead.' : ' leads.')); }
  if (a === 'out') { form.out = v; form.date = isoPlus(OUT[v].next || 1); form.tpl = ''; return drawModal(); }
  if (a === 'mode') { form.mode = v; return drawModal(); }
  if (a === 'saveNew') return saveNew();
  if (a === 'saveLog') return saveLog();
  const l = lead() || (id && S.leads.find(x => x.id === id));
  if (a === 'waOpen' && l) { const txt = $('#waTxt').value; window.open('https://wa.me/91' + l.mobile + '?text=' + encodeURIComponent(txt), '_blank', 'noopener'); return; }
  if (a === 'waCopy') { const el = $('#waTxt'); try { await navigator.clipboard.writeText(el.value); toast('Copied.'); } catch (x) { el.select(); toast('Selected. Please copy it.'); } return; }
  if (a === 'eSave' && l) {
    const nm = $('#eName').value.trim(); if (!nm) return;
    const nd = {name: nm, product: $('#eProd').value, city: $('#eCity').value.trim(), budget: Number($('#eBud').value) || 0, source: $('#eSrc').value, wa: $('#eWa').value};
    const ch = Object.keys(nd).filter(k => nd[k] !== l[k]).map(k => ({name:'name', product:'requirement', city:'city', budget:'budget', source:'source', wa:'WhatsApp check'}[k]));
    if (!ch.length) { form.mode = ''; return drawModal(); }
    return act1(async () => { await upd(l, nd, logEntry('edit', 'Changed: ' + ch.join(', '))); form.mode = ''; drawModal(); }, 'Changes saved and recorded in the ledger.');
  }
  if (a === 'dGo' && l) {
    if (!isOwner()) return; const r = $('#dReason').value.trim(); if (!r) { $('#dErr').textContent = 'Please enter the reason.'; return; }
    return act1(async () => { await B.db.batch([{op: 'set', path: 'deleted/' + l.id, data: {no: l.no, name: l.name, mobile: l.mobile, owner: l.owner, ownerName: l.ownerName, stage: l.stage, badge: l.badge, reason: r, by: S.me.uid, byName: S.me.name, at: Date.now()}}, {op: 'del', path: 'leads/' + l.id}, {op: 'del', path: 'phones/' + l.mobile}]); closeModal(); }, l.name + ' was deleted.');
  }
  const reopen = x => upd(x, {stage: 'contacted', badge: 'low', na: 0, next: isoPlus(0), review: '', reason: ''}, logEntry('reopen', 'Please try again'));
  if (a === 'reopen' && l) return act1(async () => { await reopen(l); closeModal(); }, 'The lead is back in today\'s calling list with the badge Low.');
  if (a === 'rre' && l) return act1(() => reopen(l), 'Sent back to ' + l.ownerName + '\'s calling list for today.');
  if (a === 'rok' && l) return act1(() => upd(l, {review: 'ok', okBy: S.me.uid, okByName: S.me.name}, logEntry('ok', '')), 'Accepted. The ledger records who checked it.');
  if (a === 'pwSave') { const cur = $('#pCur').value, nw = $('#pNew').value; if (nw.length < 6) { $('#pErr').textContent = 'The new password needs at least 6 characters.'; return; } if (busy) return; busy = true; try { await B.auth.changePassword(cur, nw); busy = false; closeModal(); toast('Password changed.'); } catch (x) { busy = false; $('#pErr').textContent = authMsg(x); } return; }
  if (!isOwner()) return;
  if (a === 'newUser') { M = {kind: 'user'}; return drawModal(); }
  if (a === 'resetPw') { M = {kind: 'user', id}; return drawModal(); }
  if (a === 'toggle') { const u = S.users.find(x => x.uid === id); return act1(() => B.db.update('users/' + id, {active: !u.active}), u.name + '\'s login is now ' + (u.active ? 'off.' : 'on.')); }
  if (a === 'saveUser') {
    const name = $('#uName').value.trim(), lid = $('#uId').value.trim().toLowerCase(), pw = $('#uPw').value.trim(), err = x => { $('#uErr').textContent = x; };
    if (!name || !/^[a-z0-9._-]{3,30}$/.test(lid) || pw.length < 6) return err('Please enter the name, a Login ID of 3 to 30 small letters or numbers, and a password of at least 6 characters.');
    if (busy) return; busy = true;
    try { const ex = await B.db.get('logins/' + lid); if (ex.exists) { busy = false; return err('This Login ID is already taken. Please choose another.'); }
      const email = synth(lid), uid = await B.auth.createUser(email, pw);
      await B.db.batch([{op: 'set', path: 'users/' + uid, data: {name, role: $('#uRole').value, loginId: lid, active: true, at: Date.now(), by: S.me.uid}}, {op: 'set', path: 'logins/' + lid, data: {email, uid, at: Date.now()}}]);
      busy = false; closeModal(); toast('Login created. Please give ' + name + ' the Login ID "' + lid + '" and the password.');
    } catch (x) { busy = false; err(authMsg(x)); } return;
  }
  if (a === 'pwReset') {
    /* a password can only be changed by its own user, so the person gets a fresh account behind the same Login ID and keeps all leads */
    const u = S.users.find(x => x.uid === M.id), pw = $('#uPw').value.trim(); if (pw.length < 6) { $('#uErr').textContent = 'The password needs at least 6 characters.'; return; }
    if (busy) return; busy = true;
    try { const email = synth(u.loginId), nuid = await B.auth.createUser(email, pw), now = Date.now();
      const ops = [{op: 'set', path: 'users/' + nuid, data: {name: u.name, role: u.role, loginId: u.loginId, active: true, at: u.at || now, by: S.me.uid, prevUids: (u.prevUids || []).concat(u.uid)}},
        {op: 'update', path: 'users/' + u.uid, data: {active: false, replacedBy: nuid, role: 'replaced'}}, {op: 'set', path: 'logins/' + u.loginId, data: {email, uid: nuid, at: now}}];
      S.leads.filter(x => x.owner === u.uid).forEach(x => { ops.push({op: 'update', path: 'leads/' + x.id, data: {owner: nuid}}); ops.push({op: 'update', path: 'phones/' + x.mobile, data: {owner: nuid}}); });
      for (let i = 0; i < ops.length; i += 400) await B.db.batch(ops.slice(i, i + 400));
      busy = false; closeModal(); toast('New password set for ' + u.name + '.');
    } catch (x) { busy = false; $('#uErr').textContent = authMsg(x); } return;
  }
  if (a === 'tplSave') { const txt = $('#tp-' + v).value; return act1(async () => { const d = await B.db.get('config/templates'); if (d.exists) await B.db.update('config/templates', {tpl: {[v]: txt}}); else await B.db.set('config/templates', {tpl: {[v]: txt}}); document.activeElement.blur(); }, 'Message saved.'); }
  if (a === 'tplReset') return act1(async () => { const t2 = Object.assign({}, S.tpl); delete t2[v]; await B.db.set('config/templates', {tpl: t2}); document.activeElement.blur(); S.tpl = t2; render(); }, 'Back to the original message.');
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'nMob' || t.id === 'xMob') { const d = mobOf(t.value); if (d !== t.value) t.value = d; }
  if (SALES.input(t)) return;
  if (t.id === 'q') { S.q = t.value; render(); }
  else if (t.id === 'fDate') { form.date = t.value; const b = document.querySelector('[data-act="saveLog"]'); if (b) b.disabled = !t.value; }
  else if (t.id === 'fNote') form.note = t.value;
  else if (t.id === 'fValue') { form.value = t.value; const b = document.querySelector('[data-act="saveLog"]'); if (b) b.disabled = !(Number(t.value) > 0); }
});
document.addEventListener('change', e => {
  const t = e.target, l = lead();
  if (SALES.change(t)) return;
  if (t.id === 'whoF') { S.whoF = t.value; render(); }
  else if (t.id === 'teamWho') { S.teamWho = t.value; render(); }
  else if (t.id === 'wkDay') { if (t.value) { S.wkDay = t.value; render(); } }
  else if (t.id === 'tdView') { S.tdView = t.value; render(); }
  else if (t.id === 'tdDate') { if (t.value) { S.tdDate = t.value; render(); } }
  else if (t.id === 'askD') { S.askD = Number(t.value); render(); }
  else if (t.id === 'teamDrop') { S.teamDrop = t.value; render(); }
  else if (t.id === 'fReason') { form.reason = t.value; drawModal(); }
  else if (t.id === 'waTpl' && l) { form.tpl = t.value; $('#waTxt').value = fill(t.value, l); }
  else if (t.id === 'badgeSel' && l) { const nb = t.value, old = l.badge; act1(async () => { await upd(l, {badge: nb}, logEntry('badge', BADGE[old] + ' to ' + BADGE[nb] + ' (changed by hand)')); setTimeout(drawModal, 200); }, 'Badge changed to ' + BADGE[nb] + '.'); }
  else if (t.id === 'reassign' && l) { const u = S.users.find(x => x.uid === t.value); act1(async () => { await B.db.batch([{op: 'update', path: 'leads/' + l.id, data: {owner: u.uid, ownerName: u.name, updatedAt: Date.now(), log: {[key()]: logEntry('assign', l.ownerName + ' to ' + u.name)}}}, {op: 'update', path: 'phones/' + l.mobile, data: {owner: u.uid, ownerName: u.name}}]); setTimeout(drawModal, 200); }, 'The lead is now with ' + u.name + '.'); }
  else if (t.dataset.act === 'role' && isOwner()) { act1(() => B.db.update('users/' + t.dataset.id, {role: t.value}), 'Role changed.'); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && M) closeModal();
  if (e.key === 'Enter' && e.target.id === 'lPw') doSignIn();
});
setInterval(() => { if (S.phase === 'in' && !M && document.activeElement === document.body) render(); }, 60000);
/* a page left open (or added to the home screen) keeps the old files: look for a newer version and reload by itself */
const CUR_V = ((/[?&]v=(\d+)/.exec((document.querySelector('script[src*="app.js"]') || {}).src || '')) || [])[1];
async function checkVersion(){
  if (!CUR_V || window.__fake || document.hidden) return;
  try { const t = (await (await fetch('version.txt?t=' + Date.now(), {cache: 'no-store'})).text()).trim();
    if (!/^\d+$/.test(t) || Number(t) <= Number(CUR_V)) return;
    const ae = document.activeElement, typing = ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) && ae.value;
    if (M || typing) return toast('A new version of the app is ready. It will load when this form is closed.');
    location.reload();
  } catch (e) {}
}
document.addEventListener('visibilitychange', checkVersion); setInterval(checkVersion, 120000); setTimeout(checkVersion, 4000);   /* keeps "late" and "pending" chips fresh */
})();
