/* End-to-end test on the in-memory fake backend: node tools/test_flow.js  ->  PASS */
const {chromium}=require('playwright');const path=require('path');const http=require('http');const fs=require('fs');
const root=path.join(__dirname,'..');
const srv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(p)]||'text/plain'});fs.createReadStream(p).pipe(r)});
const ok=(c,m)=>{if(!c){throw new Error('FAIL: '+m)}console.log('  ok',m)};
(async()=>{await new Promise(r=>srv.listen(0,r));const url='http://127.0.0.1:'+srv.address().port+'/web/_test.html';
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1150,height:850}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fonts|Failed to load resource/.test(m.text()))errs.push(m.text())});
await p.route('**fonts.googleapis.com/**',r=>r.abort());
let popups=[];await p.addInitScript(()=>{window.__opened=[];window.open=(u)=>{window.__opened.push(u);return null}});
await p.goto(url);const T=s=>p.textContent(s);const act=(a,extra='')=>p.click(`[data-act="${a}"]${extra}`);
const login=async(id,pw)=>{await p.waitForSelector('#lId');await p.fill('#lId',id);await p.fill('#lPw',pw);await act('signIn');await p.waitForSelector('#tabs')};
const logout=async()=>{await act('account');await act('signOut');await p.waitForSelector('#lId')};
const tabs=()=>p.$$eval('#tabs [data-act="tab"]',a=>a.map(x=>x.dataset.v).join(' '));
// first setup -> owner
await p.waitForSelector('#sEmail');await p.fill('#sEmail','owner@test.in');await p.fill('#sPw','secret1');await act('setup');await p.waitForSelector('#tabs');
ok(await tabs()==='today leads cust ask team sales exp review data people msgs','owner tabs');
// logins
await act('tab','[data-v="people"]');
for(const [n,r,i] of [['Nishant','manager','nishant'],['Payal','sales','payal'],['Khushi','sales','khushi']]){await act('newUser');await p.fill('#uName',n);await p.selectOption('#uRole',r);await p.fill('#uId',i);await p.fill('#uPw','pass123');await act('saveUser');await p.waitForSelector('#modal:empty',{state:'attached'})}
ok((await T('#view')).includes('khushi'),'three logins created');
// duplicate login id refused
await act('newUser');await p.fill('#uName','X');await p.fill('#uId','payal');await p.fill('#uPw','pass123');await act('saveUser');await p.waitForFunction(()=>document.querySelector('#uErr').textContent.includes('already taken'));await act('close');
await logout();
// sales adds leads
await login('payal','pass123');ok(await tabs()==='today leads cust ask mine','sales tabs');
const add=async(n,m)=>{await act('new');await p.fill('#nName',n);await p.fill('#nMob',m);await act('saveNew');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));const t=await p.inputValue('#waTxt');await act('close');return t};
const w=await add('Asha Verma','9000000001');ok(w.includes('Dear Asha Verma')&&w.includes('Payal')&&!w.includes('{'),'welcome message filled');
await add('Bina Rao','9000000002');
await act('new');await p.fill('#nName','Dup');await p.fill('#nMob','9000000001');await act('saveNew');await p.waitForFunction(()=>document.querySelector('#nErr').textContent.includes('already with Payal'));await act('close');ok(true,'duplicate number refused');
ok((await T('#view')).includes('New leads: please call'),'today view');
// call result -> badge Medium, next date required
await act('tab','[data-v="leads"]');await p.fill('#q','Asha');await act('open');
ok(await p.locator('[data-act="mode"][data-v="del"]').count()===0,'sales has no Delete');
await act('out','[data-v="info"]');await p.fill('#fDate','');ok(await p.isDisabled('[data-act="saveLog"]'),'cannot save without next date');
const d=new Date(Date.now()+2*864e5);const ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
await p.fill('#fDate',ds);await p.fill('#fNote','Liked two designs');await act('saveLog');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));
ok((await p.inputValue('#waTxt')).includes('sharing the details and designs'),'details message offered');
await act('waOpen');ok((await p.evaluate(()=>window.__opened[0]||'')).startsWith('https://wa.me/919000000001?text=Dear'),'WhatsApp link');await act('close');
await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Medium 1'));ok(true,'badge moved to Medium');
// visit booked -> High; manual badge change; edit
await act('open');await act('out','[data-v="vb"]');await act('saveLog');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));ok((await p.inputValue('#waTxt')).includes('is confirmed for'),'visit message');await act('close');
await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('High 1'));
await act('open');await act('mode','[data-v="edit"]');await p.fill('#eBud','90000');await act('eSave');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('Changed: budget'));await act('close');ok(true,'edit recorded in ledger');
// Bina: not interested after one no-answer -> review with red mark
await p.fill('#q','Bina');await act('open');await act('out','[data-v="na"]');await act('saveLog');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));await act('close');
await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('1 call'));
await act('open');await act('out','[data-v="lost"]');ok(await p.isDisabled('[data-act="saveLog"]'),'reason required');await p.selectOption('#fReason','Price too high');await act('saveLog');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));await act('close');
await act('tab','[data-v="mine"]');ok((await T('#view')).includes('My report')&&(await p.locator('[data-act="dl"]').count())===0,'my report, no download');
await logout();
// other sales person sees nothing of Payal
await login('khushi','pass123');await act('tab','[data-v="leads"]');ok(!(await T('#view')).includes('Asha')&&(await T('#view')).includes('All 0'),'sales isolation');await logout();
// manager: sees all, reviews, cannot delete or download
await login('nishant','pass123');ok(await tabs()==='today leads cust ask mine sales exp review','manager tabs');
await act('tab','[data-v="review"]');ok((await T('#view')).includes('Never spoke, yet marked Not interested'),'red mark shown');
await act('rre');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Awaiting review (0)'));ok(true,'manager sent it back');
await act('tab','[data-v="leads"]');await p.fill('#q','Asha');await act('open');ok(await p.locator('[data-act="mode"][data-v="del"]').count()===0,'manager has no Delete');
await p.selectOption('#reassign',{label:'Khushi'});await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('Payal to Khushi'));await act('close');ok(true,'reassigned');await logout();
// Ask: ready questions
await login('payal','pass123');await act('new');await p.fill('#nName','Junk Person');await p.fill('#nMob','+91 90000-00003');ok(await p.inputValue('#nMob')==='9000000003','pasted number with +91 is cleaned');await p.fill('#nCity','Bhilai');await act('saveNew');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('This is the message'));await act('close');
await act('tab','[data-v="leads"]');await p.fill('#q','Bhilai');await act('open');ok((await T('#modal')).includes('City Bhilai'),'city saved and searchable');await act('out','[data-v="junk"]');ok(await p.locator('#fDate').count()===0,'junk asks for no date');await act('saveLog');await p.waitForSelector('#modal:empty',{state:'attached'});await p.fill('#q','');ok(!(await T('#view')).includes('Junk Person'),'junk lead leaves the list');await p.click('[data-act="bf"][data-v="junk"]');ok((await T('#view')).includes('Junk Person'),'junk has its own list');await p.click('[data-act="bf"][data-v="all"]');await act('tab','[data-v="today"]');ok((await T('#view')).includes('ended in Junk or Not interested'),'junk call is counted in calls done today');await p.click('button.kpi[data-act="tdDone"]');ok((await T('#view')).includes('Calls made, in all')&&(await T('#view')).includes('Junk Person')&&(await T('#view')).includes('Junk: wrong number or not an enquiry: 1'),'calls done today opens the full list of the day');await p.selectOption('#tdView','today');
ok(!(await T('#view')).includes('Next 7 days ('),'today shows only today');await p.click('[data-act="tdDay"]:nth-of-type(2)');ok((await T('#view')).includes('Follow-ups on'),'one date view from the day buttons');await p.selectOption('#tdView','next7');ok((await T('#view')).includes('Next 7 days ('),'next 7 days on request');await p.selectOption('#tdView','last7');ok((await T('#view')).includes('Worked on in the last 7 days ('),'last 7 days view');await p.selectOption('#tdView','today');await act('tab','[data-v="ask"]');ok(await p.locator('[data-act="ask"][data-v="nowork"]').count()===0&&await p.locator('[data-act="ask"][data-v="month"]').count()===0,'sales sees only own questions');await act('ask','[data-v="me"]');ok((await T('#askA')).includes('Performance points'),'my own performance answer');await logout();
await login('nishant','pass123');await act('tab','[data-v="ask"]');await p.selectOption('#askD','7');await act('ask','[data-v="notconv"]');ok((await T('#view')).includes('not converted in the last 7 days')&&(await T('#askA')).includes('lead'),'ready question answered');await act('ask','[data-v="nowork"]');ok((await T('#askA')).includes('Points today'),'manager question');ok(await p.locator('[data-act="ask"][data-v="month"]').count()===0,'manager has no owner questions');await logout();
// manager: sales tracker
await login('nishant','pass123');await act('tab','[data-v="sales"]');await act('s-new');await p.fill('#xMob','9000000001');ok((await T('#xLead')).includes('DL-'),'sale finds the lead');
ok(await p.inputValue('#xName')==='Asha Verma','customer name filled from the lead');await p.selectOption('#xExec',{label:'Payal'});await p.selectOption('#xCat','Earrings');await p.selectOption('#xType','mto');await p.fill('#xCt','2.5');await p.fill('#xG','4');await p.fill('#xTot','100000');await p.fill('#xDisc','10000');await p.fill('#xUpi','30000');await act('s-save');ok((await T('#xErr')).includes('where the client came from'),'source is required');await p.selectOption('#xSrc','lead');
ok(await p.locator('#xCost').count()===0,'manager cannot see cost');await act('s-save');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('SL-00001'));
let sv=await T('#view');ok(sv.includes('₹90,000')&&sv.includes('2.5 ct')&&sv.includes('₹60,000')&&sv.includes('Run rate')&&sv.includes('At the same pace'),'sale, balance and run rate shown');
ok(sv.includes('Orders still to deliver (1)'),'order waits for delivery');
ok(await p.evaluate(()=>[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Payal')&&r.textContent.includes('₹500'))&&[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Nishant')&&r.textContent.includes('₹250'))),'incentive 200 per carat to the seller, 100 to the manager');
await act('s-new');await p.fill('#xMob','9000000001');await p.selectOption('#xExec',{label:'Nishant'});await p.selectOption('#xSrc','owner');await p.fill('#xCt','1');await p.fill('#xTot','50000');await act('s-save');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('SL-00002'));
ok(await p.evaluate(()=>[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Nishant')&&r.textContent.includes('₹250'))),'owner reference earns no incentive');ok((await T('#view')).includes('Repeat buyers (1)')&&(await T('#view')).includes('One-time buyers (0)'),'repeat buyer found');
await act('s-new');await p.fill('#xName','Exchange Buyer');await p.selectOption('#xExec',{label:'Payal'});await p.selectOption('#xSrc','walkin');await p.selectOption('#xKind','exch');await p.fill('#xCt','3');await p.fill('#xTot','70000');await act('s-save');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('SL-00003'));ok(await p.evaluate(()=>[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Payal')&&r.textContent.includes('₹500')&&r.textContent.includes('To be paid'))),'exchange sale earns no incentive');ok(await p.locator('[data-act="s-incpay"]').count()===0,'manager cannot mark incentive as paid');
await act('tab','[data-v="exp"]');await p.selectOption('#ex-kind','in');await p.fill('#ex-amt','30000');await act('s-exadd');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('₹30,000Petty cash in hand now')&&document.querySelector('#ex-kind').value==='petty');await p.fill('#ex-amt','25000');await p.fill('#ex-note','Shop rent');await act('s-exadd');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Shop rent'));ok((await T('#view')).includes('₹5,000Petty cash in hand now'),'petty cash balance: received 30,000, spent 25,000');ok(await p.locator('[data-act="s-exdel"]').count()===0,'manager adds an expense but cannot delete it');await act('tab','[data-v="sales"]');ok(!(await T('#view')).includes('Gross profit'),'manager sees no profit');
await p.selectOption('#sTp','q');ok((await T('#view')).includes('Quarter 3 of 2026-27'),'quarterly target period');await p.selectOption('#sTp','m');
await p.fill('tr:has-text("Payal") [id^="tg-"][id$="-amt"]','320000');ok(await p.locator('#tg-store-amt[disabled]').count()===1,'manager cannot set the store target');await act('s-tgt');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('50%')&&document.querySelector('#view').textContent.includes('Needed per week'));ok((await T('#view')).includes('₹90,000'),'manager gave a target: 50% done, rest shown');
await p.selectOption('[data-sf="cat"]','Studs');ok((await T('#view')).includes('Sales register: ')&&!(await T('#view')).includes('SL-00001'),'category filter');await act('s-clear');
await p.click('tr:has-text("SL-00001") [data-act="s-open"]');await p.waitForSelector('#pAmt');await p.fill('#pAmt','60000');await act('s-pay');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('Fully paid'));ok(true,'payment added');
ok(await p.locator('[data-act="s-del"]').count()===0,'manager cannot delete a sale');await act('s-deliv');await p.waitForFunction(()=>document.querySelector('#modal').textContent.includes('Delivered'));
await p.fill('#rWhy','size issue');await p.fill('#rAmt','90000');await act('s-ret');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Sales returns in')&&document.querySelector('#view').textContent.includes('size issue'));ok(true,'return recorded');await act('close');ok(await p.evaluate(()=>[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Payal')&&r.textContent.includes('₹0'))),'returned sale earns no incentive');await logout();
await login('payal','pass123');await act('tab','[data-v="mine"]');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Incentive this month'));ok((await T('#view')).includes('Incentive this month')&&(await T('#view')).includes('This quarter'),'executive sees own sales, incentive and targets in My report');await logout();
// owner: team report, download, delete, templates, password reset, turn off
await login('owner@test.in','secret1');
ok((await T('#view')).includes('Team report')&&(await T('#view')).includes('Khushi'),'team report');
ok((await T('#view')).includes('Work done on')&&(await T('#view')).includes('whole team')&&(await T('#view')).includes('Sale entered')&&(await T('#view')).includes('New lead entered'),'day work log for the whole team');
ok((await T('#view')).includes('Performance points')&&(await T('#view')).includes('Why leads are being lost')&&(await T('#view')).includes('No work today'),'points and lost-lead tables');
const [dl]=await Promise.all([p.waitForEvent('download'),act('dl','[data-v="all"]')]);const csv=fs.readFileSync(await dl.path(),'utf8');ok(csv.includes('Asha Verma')&&csv.includes('9000000001'),'owner download');
await p.selectOption('#teamWho',{label:'Khushi'});ok((await T('#view')).includes("Khushi's report"),'person report');
await act('tab','[data-v="sales"]');await p.click('#view h3:has-text("Sales register") + .tbl tr:has-text("SL-00001") [data-act="s-open"]');await act('s-retundo');await p.waitForFunction(()=>!document.querySelector('#modal').textContent.includes('Returned on'));await act('close');await p.click('tr:has-text("Payal") [data-act="s-incpay"]');await p.waitForFunction(()=>[...document.querySelectorAll('#view tr')].some(r=>r.textContent.includes('Payal')&&r.textContent.includes('Paid ₹500')));ok(true,'owner marked incentive as paid');const [sd]=await Promise.all([p.waitForEvent('download'),act('s-dl')]);ok(fs.readFileSync(await sd.path(),'utf8').includes('SL-00001'),'owner sales download');
await p.click('#view h3:has-text("Sales register") + .tbl tr:has-text("SL-00001") [data-act="s-open"]');await p.waitForSelector('#xCost');await p.fill('#xCost','70000');await act('s-save');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Gross profit: ₹20,000'));ok((await T('#view')).includes('Net after expenses: -₹5,000'),'owner profit: gross 20,000 less expenses 25,000');
await p.click('#view h3:has-text("Sales register") + .tbl tr:has-text("SL-00001") [data-act="s-open"]');await p.fill('#dWhy','test');await act('s-del');await p.waitForFunction(()=>!document.querySelector('#view').textContent.includes('SL-00001'));ok(true,'owner deleted a sale');
await act('tab','[data-v="data"]');await p.selectOption('#im-who',{label:'Nishant'});await p.setInputFiles('#im-file',path.join(root,'tools','import-sample.json'));await act('imGo');await p.waitForFunction(()=>document.querySelector('#im-msg').textContent.includes('1 lead brought in for Nishant')&&document.querySelector('#im-msg').textContent.includes('1 skipped'));ok(true,'old leads brought in, a number already present is skipped');
await act('tab','[data-v="leads"]');await p.fill('#q','Old One');await act('open');ok((await T('#modal')).includes('old Excel record')&&(await T('#modal')).includes('wants designs')&&(await T('#modal')).includes('Medium'),'imported lead shows its old remark and badge');await act('close');await p.fill('#q','');
await act('tab','[data-v="ask"]');await act('ask','[data-v="month"]');ok((await T('#askA')).includes('Net after expenses'),'owner month question');await act('ask','[data-v="inc"]');ok((await T('#askA')).includes('Incentive'),'owner incentive question');
await act('tab','[data-v="msgs"]');await p.fill('#tp-na','Dear {name}, we missed you. {executive}');await act('tplSave','[data-v="na"]');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('(edited)'));ok(true,'template edited');
await act('tab','[data-v="leads"]');await p.fill('#q','Bina');await act('open');await act('mode','[data-v="del"]');await act('dGo');await p.fill('#dReason','test entry');await act('dGo');await p.waitForFunction(()=>!document.querySelector('#view').textContent.includes('Bina'));ok(true,'owner deleted a lead');
ok(await p.evaluate(()=>!!window.__fake.store['deleted/'+Object.keys(window.__fake.store).find(k=>k.startsWith('deleted/')).split('/')[1]]),'deletion recorded');
await act('tab','[data-v="people"]');await p.click('tr:has-text("Khushi") [data-act="resetPw"]');await p.fill('#uPw','newpass9');await act('pwReset');await p.waitForSelector('#modal:empty',{state:'attached'});
await p.click('tr:has-text("Payal") [data-act="toggle"]');await p.waitForFunction(()=>[...document.querySelectorAll('tr')].some(r=>r.textContent.includes('Payal')&&r.textContent.includes('Off')));await logout();
await login('khushi','newpass9');await act('tab','[data-v="leads"]');await p.waitForFunction(()=>document.querySelector('#view').textContent.includes('Asha'),null,{timeout:5000});ok(true,'new password works and leads kept');await logout();
await p.fill('#lId','payal');await p.fill('#lPw','pass123');await act('signIn');await p.waitForFunction(()=>document.body.textContent.includes('turned off'));ok(true,'turned-off login blocked');
// phone width: no sideways scroll
await act('signOut');await login('owner@test.in','secret1');await p.setViewportSize({width:400,height:800});await p.waitForTimeout(200);ok(await p.evaluate(()=>document.documentElement.scrollWidth)<=400,'no sideways scroll at 400px');
await p.setViewportSize({width:1150,height:850});await p.screenshot({path:path.join(root,'tools','shot.png'),fullPage:true});
ok(errs.length===0,'no page errors '+errs.join(' | '));
console.log('PASS');await b.close();srv.close()})().catch(e=>{console.error(e.message);process.exit(1)});
