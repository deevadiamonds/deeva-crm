# Deeva CRM — project notes for Claude

Lead follow-up app for **Deeva Diamonds** (lab-grown diamond store, VIP Road, Raipur). Owner: Mayuresh Sisodiya (always
"Sisodiya"; brand always "Deeva", never "Diva"). He talks in Hindi/Hinglish and is not a developer: he says what should
change, Claude does code, test and deploy, then explains in plain Hindi what changed and what he must do himself.
**All UI text is formal English** (his decision, 19 Dec 2026), British spelling, sentence case.

**Completely separate from Deeva Orders and Team Kaam** (his decision, 19 Dec 2026): own repo, own Firebase project, own logins.

## Where things live

| What | Where |
|---|---|
| Repo | `github.com/deevadiamonds/deeva-crm`, branch `main`, public (code only; never customer data or tokens) |
| Live app | https://deevadiamonds.github.io/deeva-crm/ — `.github/workflows/pages.yml` on push to `web/**` |
| Firebase | project "Deeva CRM", ID `double-reef-462304-a9` (number 214978134434; an old empty Google Cloud project reused because the account hit its project limit). **Blaze plan since 20 Dec 2026** (billing account "My Billing Account", the same one as Deeva Orders; 1 budget). Auth Email/Password, Firestore `(default)` asia-south1. Web config in `web/config.js` |
| Rules | `firestore.rules` — no CI deploy yet: paste into Firebase console → Firestore → Rules → Publish (done 19 Dec 2026 through Chrome) |
| Clickable demo | claude.ai artifact https://claude.ai/artifact/KfGWjTU22rSMoKeKYseNWd (sample data; the app's look came from it) |

## Roles (users/{uid}.role)

| Role | Can |
|---|---|
| `owner` (Mayuresh, first setup) | everything: all leads, Team report, Customer data + **download**, Team (create logins, roles, turn off, set a new password), Messages (templates), **delete a lead** (reason required, recorded in `deleted/`) |
| `manager` | all leads, assign / reassign, Review of closed leads (not his own closures), My report. No delete, no download, no team report, no logins |
| `sales` | only their own leads (rules enforce it), add, call update, edit details, My report. No delete, no download |

Owner's rules: only he creates logins and decides roles; only he deletes; only he has the whole-team report and downloads;
everyone sees their own report ("My report"), which cannot be downloaded.

## How it works

- The new-lead form has no remark box (owner, 21 Dec 2026: remarks typed there hid real calls); remarks go with a call result.
- Every lead is entered by hand ("+ New lead"); one mobile number can exist once (`phones/{mobile}`).
- A call cannot be saved without the next follow-up date; "Today" builds itself (overdue, new, due today). Day buttons with
  counts (today + next 7 days) and a "Show" choice: today, one date, next 7 days, worked on in the last 7 days.
- Badge: new lead = Low; "details or designs shared" → Medium; visit booked / visited / token → High; Not interested → that
  badge (reason required). The badge only rises automatically; it can be changed by hand (logged).
- Junk (21 Dec 2026): call result "Junk: wrong number or not an enquiry" → stage `junk`, badge `junk`, no date, no reason,
  no WhatsApp sheet; leaves the calling lists, has its own pill in Leads and its own group in Customer data, goes to Review.
- City (`city`, with suggestions) on new lead and edit; old Excel leads read it from `firstNote`. Pasted mobile numbers are
  cleaned to the last 10 digits (`mobOf`).
- 6 calls with no answer → stage `pool` (No response). `lost` / `pool` go to Review (`review: pending` → `ok`, or sent back).
  Red marks: never spoke yet Not interested, closed after 1 call, 6 calls within 5 days.
- Speed: minutes from entry to first call counted in store hours 10:30–21:30 (`officeMin`), stored as `resp`.
- WhatsApp: after every save the matching message template opens (`TPL`, editable by the owner in `config/templates.tpl`),
  sent through `wa.me` for now.

## Sales tracker (added 20 Dec 2026, `web/sales.js`)

- Tab "Sales" for owner and manager. The manager enters every sale ("+ New sale") and chooses the executive it belongs to.
  `sales/{id}` (`SL-00001`, counter `counters/sales`): day, ym, type (stock / mto / custom), customer, mobile, city, exec,
  category, pieces, gold karat / colour / grams, diamond carats / shape, IGI, total, discount, net, `pay{}` (date, mode,
  amount), edd, delivered, `ret` (return / exchange, refund, reason), leadId (matched by mobile).
- Dashboard per month with filters (executive, category, sale type, gold, shape, city): sales, carats, gold grams, money
  received by mode, balance to collect, bookings, returns, run rate (month-end projection in carats and rupees), executive
  table this month vs last month vs target, orders still to deliver, register.
- Targets: doc per period in `targets/` — month `YYYY-MM`, quarter `FY2026-Q3`, half `FY2026-H2`, year `FY2026` (financial year
  April–March) = `{store, by:{uid:{amt,ct}}}`. Owner sets the store target; the manager divides it between himself and the
  executives. Tracker shows done, still to do, % and needed per week.
- Incentive (owner's rule, 20 Dec 2026): ₹200 per carat to the seller (manager included), plus ₹100 per carat to the manager
  (`mgr` on the sale) on a sales executive's sale. `src` = lead / walkin / visit / own / ref / owner; `owner` (owner's
  reference) and returned sales earn nothing. Rates are `RATE` / `MRATE` in `sales.js`.
- A returned sale is left out of sales figures, targets and incentive (it stays in the register and the returns list).
- Exchange sale (`exch: true`, old Deeva jewellery taken back against a new piece): counted as a sale, earns no incentive.
- Incentive paid: `incPaid/{YYYY-MM_uid}` = `{uid, ym, amt, day}`; only the owner marks / undoes; the person sees "Received" in My report.
- Tab "Expenses" (owner + manager): `expenses/{id}` = `{day, ym, cat, amt, note, by}`; manager adds, only the owner deletes.
  Owner's profit box in Sales: gross profit and margin (from purchase cost) less expenses. Manager never sees cost or profit.
- Buyers: repeat / one-time list with purchase history, matched by mobile (owner can download).
- Owner only: cost per piece (`saleCosts/{id}`, gives gross profit), download, delete (recorded in `deleted/`), remove a payment or a return.
- Sales executives have no Sales tab; "My report" shows their own sales this month, last month and target %.

## Points and lost-lead reports (added 20 Dec 2026, `app.js`)

- Performance points (`PTS`): call 1, spoke +2, new lead 2, visit booked 5, customer attended in store 10, token 10, sale 20,
  carat 10. Team report shows today and this month for everyone ("No work today" chip); each person sees own in My report.
- Calls are counted with `CALLX` (call results + Not interested + Junk) in Today, the day log, points and reports (owner, 24 Dec
  2026: a call that ends in junk is still a call). Today's "Calls done today" and "Leads added today" tiles open the day log
  (`tdView = 'done'`). Day log (owner, 24 Dec: keep it simple): ONE total of calls with its split (carried forward / junk /
  not interested), result pills that filter, and one card per customer (result, remark, time saved, next follow-up). No tables.
- "Work done on <date>" (`dayWork`): every entry of one day in time order (call result, remark, new lead, sale, next
  follow-up) with a date picker; whole team at the top of Team report, one person in the person report / My report.
- Team report "Why leads are being lost": leads that had reached Medium / High and are now Not interested (reason, last
  remark), and leads open 90+ days. Filter by executive.
- Expenses tab is also the petty cash ledger: entry `kind` in / out, `from` petty / direct; running petty cash balance.
- Tab "Ask" (everyone): ready questions (`ASK` in `app.js`, `who` = all / team / boss / owner) answered from the app's own
  data, with a days choice (7 to 90). No AI: the owner decided against AI on 20 Dec 2026 ("AI मत डालो"). New questions = one
  more entry in `ASK`.

## Planned next (owner's decisions, 19 Dec 2026)

1. WhatsApp Cloud API directly on **+91 92323 79918** (WhatsApp account "Deeva Diamonds", ID 1120666233639457, phone number
   ID 1406704459185176 — NOT the AiSensy number 92016 61918, which stays for old-list broadcasts): incoming message → lead.
   Needs Blaze plan + Cloud Functions + a Meta developer app. Check before connecting whether the phone's WhatsApp Business
   app keeps working (coexistence) and tell the owner first.
2. Chat screen + AI bot answering from the owner's FAQ, writing a summary remark (marked as AI) and raising the badge.
3. Templates screen (submit to Meta for approval) + broadcast by badge (owner only).
4. Instagram / Facebook DMs last.

Old Excel leads (20 Dec 2026): owner-only "Bring in old leads" box in Customer data reads an import file (JSON list of
`{n, m, s, p, b, c, lc, o, bd, fn, nt, nx}`; sample in `tools/import-sample.json`), gives every lead to the chosen person,
skips numbers already present, marks leads `imp: true`. The real file (361 of the 367 rows; 4 repeated numbers and 2
nine-digit numbers left out) was given to the owner in chat, never committed. Old contact = one log entry: `na`, `cb` or
`imp` ("Spoke to the customer (old Excel record)"). Follow-ups were spread 40 a day from 21 Dec 2026. The 44 old sales
were NOT imported (owner's decision).

## Files and tests

- `web/index.html` + `app.css` + `app.js` + `sales.js` (the app; talks only to `window.CRM_BACKEND`) + `backend.js` (Firebase adapter) + `config.js`.
- `tools/fake-backend.js` + `web/_test.html` + `tools/test_flow.js`: `node tools/test_flow.js` → `PASS` (setup, logins, roles,
  isolation, badges, messages, review, reassign, sales tracker, incentive, targets, expenses, download, delete, password reset, phone width). Run after every change.
- Bump `?v=` in `index.html` AND the same number in `web/version.txt` whenever `app.js` / `sales.js` / `app.css` change. An open
  page checks `version.txt` (on coming back to the app, and every 2 minutes) and reloads itself when the number is higher.
