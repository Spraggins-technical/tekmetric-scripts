# Spraggins Auto Repair — Tekmetric Tampermonkey scripts

Userscripts that add buttons and helpers to Tekmetric (shop.tekmetric.com) for Spraggins Auto Repair.
The owner (JMS, shop mechanic and Tekmetric admin) is not a programmer: explain things in plain shop language,
keep answers short, and do the git work yourself.

## Shops
| Tekmetric shop id | Name | Town |
|---|---|---|
| `10130` | SAR1 | Longview, TX |
| `12649` | SAR2 | Tyler, TX |

Every Tekmetric URL contains the shop id: `/admin/shop/<id>/...`. Scripts decide which shop they're on from the URL.
All scripts work at both shops (`SHOPS = ['10130', '12649']` where a script checks). Exceptions: the sticker printer
only prints Longview's stickers (Tyler uses its own oil sticker system, not ours).

## Golden rules
1. **Never change anything on a real repair order while testing.** Read-only exploring is fine. If a test must type into
   a box (chat, concern dialog), clear it / click Cancel. Ask before saving anything to an RO.
2. **Every change to a script = raise `@version`.** Tampermonkey only updates when the version goes up.
3. Commit and push to `main` when a change is done. The scripts auto-update on every shop PC from
   `https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/<file>` (GitHub caches ~5 min).
4. Keep each script self-contained (no shared files) — each is installed separately. Keep the header block:
   `@match https://shop.tekmetric.com/admin/shop/*`, `@updateURL`/`@downloadURL` to the raw GitHub URL,
   `if (window.top !== window) return;` guard, and the `// UPDATES:` comment.
5. Client-facing wording says **"client"**, never "customer".
6. Floating buttons go in the shared **"⠿ Tools" dock** (`#sar-dock`), never their own `position: fixed` spot.
   Every button script carries the same `sarDock(el, order)` block (between `// ===== Shared tool dock` and
   `// ===== end shared tool dock =====`, near the end); whichever script loads first builds the dock. Order top→bottom:
   1 Inspection Helper (History Checkover + Measurements), 2 BG LPP, 3 Tires, 4 Review, 5 BG Plans (in the BG LPP script),
   6 Oil Sticker, 7 Alignment, 8 Reminders (appointment reminders).
   The dock starts bottom-left, drags by "⠿ Tools" (saved as corner + offset in `sar-dock-pos`, clamped on screen),
   double-click resets it, and – / + minimizes it (`sar-dock-min`). It hides itself when none of its buttons are showing.
   If you change the dock block, change it the same way in every script and raise each `@version`.
   One exception (owner's request, 12/20): on the Payment tab, Review also adds a glowing "⭐ Ask for a Review" card
   (`#jrr-pay`, 144 px tall like the payment-method buttons) INSIDE the page, appended to the "Repair Order Summary"
   column (the `h4`'s parent), so it takes its own space and covers nothing. Drag by ⠿ (CSS `translate`); it's back
   under the summary every time the Payment tab is opened.
7. Also update `README.md` (install table) when adding a script. A copy of every script also goes on the shop's
   flash drive folder `D:\Tekmetric Flash Script` when the owner asks.
8. **Spraggins Toolkit** (`spraggins-toolkit.user.js`) is every script in one, built by `build-toolkit.ps1`. Never edit
   the toolkit by hand. Change the separate script (raise its `@version`), then run
   `powershell -ExecutionPolicy Bypass -File .\build-toolkit.ps1` and commit both files. The build copies each script
   unchanged into its own `SAR_TOOLKIT.run('<id>', …)` section, merges `@grant`/`@connect`/`@require`, and raises the
   toolkit's version. A new script also needs a line in the build's `$features` list and in a preset if it fits.
   Presets only apply when clicked, so PCs set up earlier won't get a new feature: give it `with='<id>'` to run wherever that feature is ticked.
   Each computer's ticked features are saved in localStorage `sar-toolkit-features`. Change them from the Tampermonkey menu: "Toolkit settings".
9. **Chrome extension** (`extension/`, "Spraggins Shop Tools", MV3) is the same Toolkit without Tampermonkey. After
   `build-toolkit.ps1`, also run `powershell -ExecutionPolicy Bypass -File .\extension\build-extension.ps1`: it reads the
   `$features` list and presets from build-toolkit.ps1, copies each script unchanged into `extension/toolkit.js`, writes
   `features.js`, and raises manifest.json's version when anything changed. Hand-written: `gm-shim.js` (GM_* stand-ins:
   network → `background.js` fetch, values → chrome.storage.local `gm:<key>`, menu commands → toolbar pop-up),
   `loader.js` (which features run; ticked list in chrome.storage.local `sar-toolkit-features`, copied once from the
   page's localStorage on PCs that had the Tampermonkey Toolkit), Options page = "Toolkit settings". pdf-lib 1.17.1 and
   pdf.js 3.11.174 are bundled in `extension/lib` (no remote code allowed). The blank BG sheets are copied from `bg/`
   into `extension/bg` by the build, and background.js answers BG LPP's raw.githubusercontent.com download from there,
   so GitHub needs no permission. `host_permissions` is kept to exactly: shop.tekmetric.com, shop.usautoforce.com,
   order.ntw.com, docs.google.com, https://127.0.0.1, https://localhost (DYMO Connect is https only); `permissions` is
   only `storage`. A new site a script talks to (`@connect`) makes the build warn: add it to manifest.json
   `host_permissions` and to `extension/PRIVACY.md` + `privacy.html` only if the owner agrees.
   `extension/make-zip.ps1` makes `spraggins-tools.zip` for the Chrome Web Store (git-ignored).
   The build also copies the `// ===== BG plan rules` block of tekmetric-bg-lpp.user.js (BG_INTERVALS + due math, no DOM/GM)
   unchanged into `extension/bg-rules.js`, used by the Options page's "BG plan reminders" box (`options-bg.js`: settings in
   chrome.storage.local `gm:bgplans-settings` = BG LPP's `GM_getValue('bgplans-settings')`, and "Import BG plans").
   Test the rules with `tests/bg-plans-test.html` (open in Chrome via a local web server after the build; `node tests/bg-plans-test.js` also works if Node is installed).

## Scripts
| File | What it does | Runs on |
|---|---|---|
| tekmetric-advisor-nudges | Job Board flashing nudges (e.g. "Waiting on Customer" label) | advisor PCs |
| tekmetric-tv-mode | Shop TV: Tech Board + weekly tech hours, notes, announcements | TV PC |
| tekmetric-tech-board-hours | Hours tally on the desktop Tech Board | any |
| tekmetric-payroll-tally | Billed vs total hours for payroll | payroll PC |
| tekmetric-new-vehicle-announcer | Chime + Google US English voice when a vehicle is assigned; "Client waiting" if the chair is red | announcer PC |
| tekmetric-sheet-announcer | Speaks messages typed in the Google Sheet: "Announce" tab = Longview, "Announce Tyler" = Tyler (picked from the shop in the URL) | announcer PC (not the TV PC) |
| tekmetric-status-announcer | Soft chime (no voice) when a Job Board label changes: one tone = Ready For Q/C, two = Finished checking; same loudness as the New Vehicle chime; reads the Job Board in a hidden frame every minute (works from the Tech Board too). Toolkit: own checkbox, no preset | office PC |
| tekmetric-inspection-helper | History Checkover + Measurements on the Inspections tab (see rules below); 2.21 photo check: "Mark Complete" (button in the `[data-testid=inspection-table]` header) is stopped in the capture phase while a yellow/red row (`[data-testid^=inspection-task-row-]`) has no `[data-testid^=thumbnail-task-]` photo; flashing `#jih-photo` banner names them; closing it (✕) lets the next click through (owner 12/30: bypass allowed, reminder wanted). View mode shows only the chosen rating svg | tech/advisor PCs |
| tekmetric-oil-sticker | "🖨 Oil Sticker" sender; also adds Customer Concern "Next oil change due" (Longview only) | every PC |
| tekmetric-sticker-printer | Prints the stickers on the DYMO at the TV PC (DYMO Connect web service only; the Chrome-print backup is off since 1.1 because it went to the normal printer) | TV PC only |
| tekmetric-follow-up | "📞 Follow Up" call list from Reports → Declined Jobs (Marketable), shared "Called" notes | advisor PCs |
| tekmetric-appt-reminders | Weekday banner (2 PM) to text tomorrow's clients; "Send reminders" reads the Appointments calendar, "Text" fills Tekmetric's texting box (advisor presses Send); no lock: shows sent marks + who else is in, from the Reminders tab (see "Appointment reminders"). Toolkit: on with Follow Up + Advisor preset | advisor PCs |
| tekmetric-review-request | "⭐ Review" types a thank-you + Google review link into the RO Chat (advisor presses Send) | advisor PCs |
| tekmetric-tire-lookup | "🛞 Tires" copies the tire size and opens U.S. AutoForce + NTW (GM_openInTab) | advisor PCs |
| tekmetric-tire-to-estimate | "➕ Add to Tekmetric" on U.S. AutoForce / NTW tires (GM_setValue, nothing ordered) → fills a Tires line in the open job on that RO's Estimate tab; holds the tire ("🛞 Tire waiting" card, dock order 3) until a job editor is open. Fill only, advisor saves | advisor PCs |
| tekmetric-bg-lpp | "🛡 BG LPP" fills the BG LPP Active Delivery Sheet PDF (pdf-lib) from today's BG jobs, saves it as a Customer Concern with the PDF as media, logs a `bgplan` row to the BG Plans tab. "📋 BG Plans" (dock 5) = reminder list (see "BG plan reminders"); banner on a BG plan vehicle's RO | advisor PCs |
| tekmetric-alignment | Hunter alignment PDF → new Customer Concern "Alignment results" (description in its Finding) + PDF on the RO that's open on screen | Hunter alignment PC ("📐 Alignment" dock button, order 6) |

## Alignment results (tekmetric-alignment)
- Flow (v2.0, owner's choice 12/22 after the shared-folder version kept failing to connect): everything runs on the Hunter PC in Chrome.
  WinAlign prints the "ExpressAlign" Before/Current page to PDF in `C:\Alignments` → tech clicks "📐 Alignment" and picks the PDF(s) →
  pdf.js (main-thread worker via the second @require) → parse → printouts go in sessionStorage
  `sar-align-queue` (PDF as base64) with the RO that's open → add the concern (same addConcern steps as BG LPP, dedupe on the first line).
  On-screen messages survive the page change via sessionStorage `sar-align-msgs`. `alignment/Remove old alignment setup.bat` undoes v1.0
  (AlignInbox share, 127.0.0.1:8770 helper, startup shortcut, send button). Don't bring back the network design.
- Tekmetric loads its own pdf.js 5.x into `window.pdfjsLib` on RO pages. The standalone script (@grant none, page context)
  must keep its own 3.11 copy (grabbed at start) and keep its `pdfjsWorker` off the page except while reading, or both readers
  fail with "API version … does not match the Worker version …" (fixed in 2.4, 12/28). The toolkit is sandboxed, so it never clashed.
- PDF text order: per section ("Before Measurements" / "Current Measurements") 14 gauges, each = 2 spec limits (or `.....`) + reading:
  LF camber, caster, toe; RF camber, caster, toe; front total toe; steer ahead; LR camber, toe; RR camber, toe; rear total toe; thrust.
  The `R000346` in the corner is WinAlign's record number, NOT the Tekmetric RO.
- v2.1 (owner's choice 12/28): the printout goes on the RO open on screen. The WinAlign printout has NO VIN, so the VIN
  lookup below was removed; the button only shows on an RO. Old lookup notes, in case it's ever needed again:
  RO lookup (read-only APIs, page session cookies): `/api/search/shop/<shop>?q=<VIN>&size=20` → `entities.customers.items[].vehicles[]` (vin, ymme, id);
  `/api/shop/<shop>/repair-orders?tab=0&customerId=<id>&repairOrderStatus=1,2,3&size=100` (1,2,3 = estimate / WIP / complete = not posted);
  match `vehicleDescription` to the vehicle's ymme. Exactly one → go; else red alert, nothing attached. `?q=<RO#>` also finds
  `entities.repairOrders.items[]` with `vehicle.id` (for the planned "RO number typed in WinAlign" option — not built yet, owner to send a sample).
- Description rules (owner's): total toe; "adjusted" = toe moved > 0.05°, camber > 0.2°; caster + rear camber treated as not adjustable;
  never mention the steering wheel; no factory spec (`.....`) = leave the angle out; concern text is just "Alignment results" (no date/time) and the description goes in the concern's Finding box
  (`textarea[name=techComment]`) — owner's choice 12/28 (was in the concern text before). Dedupe on the description.

`bg/` holds the blank BG sheets (`BG_LPP_Gas_Delivery_Sheet.pdf`, `BG_LPP_Diesel_Delivery_Sheet.pdf`, AcroForm). Don't rename them.

## Shared Google pieces
- Sheet "Shop TV Board": `1lrxZhCwyhs8T3H_lBf3tv-sCReHQ46XvkksJ2EDfE0g`. Tabs in order:
  `Untitled` (TV notes — **must stay the first tab**, the TV reads the first sheet; columns Note, Show until, Color, Shop = Longview/Tyler/Both, blank = Both),
  `Sticker Requests` (form responses — also holds the BG LPP records and Follow Up notes: **never delete rows here**),
  `Announce` (Longview announcements), `Announce Tyler` (Tyler announcements),
  `BG Plans` (added 12/30, last tab: a FILTER formula in A2 copies the `lpp`/`bgplan`/`bgcall` rows out of `Sticker Requests`,
  stripping any old `client` field; C–I are readable columns pulled from the JSON. Nobody types in it. BG LPP reads only this tab).
  `Reminders` (added 12/30, last tab: same kind of FILTER formula, the `claim`/`sent`/`done` rows that have a `forDate`; A = Form timestamp,
  C–H readable columns. Nobody types in it. Appointment Reminders reads only this tab).
  Read with `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv&sheet=<tab name>`.
- Google Form (writes to `Sticker Requests`): POST `https://docs.google.com/forms/d/e/1FAIpQLScnR3gxJSsISBJ7ozBFPh3cj0Hgui8XpSGWMU_ClPP_gq7t8g/formResponse`,
  field `entry.1398448748` = a JSON string. Payload types:
  - oil sticker: `{id, ts, shop, ro, date, miles}` — the printer only prints rows with `id` and no `test`.
  - follow-up note: `{type:'followup', shop, ro, called, note, ts}` — **no `id`**.
  - BG LPP record (up to BG LPP 1.7): `{type:'lpp', shop, vin, ro, date, odo, first, svcs:[{k,plan,next}], ts}` — **no `id`, no client name** (the sheet is readable by anyone with its link; since BG LPP 1.7 names stay on the printed sheet only; rows saved before that still have `client`).
  - BG plan (BG LPP 1.8+, and Options-page imports with `src:'import'`): `{type:'bgplan', shop, ro, roId, cust, veh, vin, ymm, year, eng, fuel:'gas'|'diesel', date:'YYYY-MM-DD', odo, parts:['115','261x2',…], services:'Fuel System Service; …', svcs:[{k,plan,next}], first:{<sys>:{date,miles}}, adv, ts}` — same no-id / no-name rules. `cust`/`veh` = Tekmetric client / vehicle ids.
  - BG plan called: `{type:'bgcall', shop, key, ro, by, ts}` (`key` = the reminder's vehicle key: `v<vehicle id>`, `vin:<VIN>` or `x:<shop>:<ymm>`).
  - Appointment reminders: `{type:'claim', shop, forDate, days:[YYYY-MM-DD…], advisor, pc, time}` (1.8+: "in the list" check-in; old rows may have `takeover:true`),
    `{type:'sent', shop, forDate, appointmentId, advisor, pc, time}` (+ `how:'marked'` for the Mark sent button),
    `{type:'done', shop, forDate, advisor, pc, time, sent, total}`. `pc` = random id per Chrome profile (localStorage `sar-rem-pc`),
    `time` = ms. No client names or phone numbers. Test rows carry `test:true` and real PCs ignore them.
- Review links (Google short links): Longview `https://g.page/r/CRC5CY81vgGyEAE/review`, Tyler `https://g.page/r/CToGf0mceUNvEAE/review`.

## Tekmetric page notes (DOM)
- RO tabs are `[role=tab]` (Summary, Inspections, Estimate, Work-In-Progress, Payment). RO URL: `/repair-orders/<id>`.
- Estimate → Vehicle Issues: `[data-testid=vehicle-issues-tab]`, `add-customer-concern`, `add-technician-concern`, `job-history-tab`.
  Jobs are `[data-testid^="job-table-<n>"]`; status text "Approved on …" / "Declined on …".
- Customer Concern dialog: `textarea[name=concern]`, `textarea[name=techComment]` (finding), `input[type=file]`
  (accepts pdf; set `.files` with DataTransfer + dispatch `change`; each file shows a `.h-20.w-20` tile), Save button.
- Technician Concern dialog: rating combobox (`Checked & Okay`, `May Require Attention Soon`, `Requires Immediate Attention`, `Not Applicable`),
  `textarea[name=inspectionTask]`, `textarea[name=finding]`, file input.
- RO Chat: `[data-testid=ro-sidebar-chat-button]`, textarea placeholder "Type a message..." (set value with the native setter + `input` event). Chat = SMS, so links can't be hidden behind text.
- **The extension's content scripts and Tampermonkey scripts with grants run walled off from the page's JavaScript
  (isolated world): they see the DOM but NOT React's `__reactFiber…` keys on elements.** Testing with `javascript_tool`
  runs in the page and hides this (appointment reminders ≤1.3 read an empty calendar on real PCs, 12/30). To read page
  data, put a small function into the page with a `<script>` tag (Tekmetric has no CSP) and pass results back as a
  string in a CustomEvent (see `PAGE_READER` in tekmetric-appt-reminders). In the extension a <script> tag added by a
  content script does NOT run (no error shown, 12/30): the extension has `page-reader.js` (content script, `"world": "MAIN"`,
  no permission needed) that runs a reader function sent as text in a `sar-page-run` event. Also: the owner's own Chrome runs the
  installed scripts in test tabs too, and they share the page's localStorage/sessionStorage with injected test copies.
- Appointments calendar (react-big-calendar): each box is `.rbc-event`; its React props (`__reactFiber…` → `memoizedProps.event`)
  are Tekmetric's appointment record: `id`, `startTime` (UTC ISO), `status` (NONE / ARRIVED / NO_SHOW / CANCELED), `title`
  ("First Last's 2019 Ford Fusion"), `customer` {firstName, phone[] {number, type, primary, textable}} (null = blocked time),
  `vehicle` {year, make, model} (often empty: use the title). Day label is a button "Thursday Dec 31". Clicking a box opens a
  `.MuiPopover-paper` with `button[aria-label=Message]` → texting panel (`.z-1300.fixed.bottom-0`, header = client name,
  textarea "Type a message...", message bubbles `.whitespace-pre-wrap.break-words`, close = `svg[data-testid=CloseIcon]`).
- Inspection rows: `textarea[name=finding]`; ratings `svg[data-testid=good|may-rqr-attn|rqr-attn|na]`.
- Declined Jobs report: `/admin/shop/<id>/reports/customer/declined-jobs?start=<ISO with offset>&end=<ISO>&page=N`.
  First cell of each row is a `<th>` with the RO link. Slow: ~15 s per 100 rows; use the pager's last button to go next.
- Shop switcher: SAR1/SAR2 links `/admin/shop/<id>/repair-orders`.
- Read-only JSON APIs (page cookies, plain `fetch`): `/api/profile` (logged-in user: firstName, fullName);
  `/api/shop/<shop>/repair-order/<roId>` (repairOrderNumber, milesIn, postedDate, completedDate, serviceWriterAccountFullName,
  customer.id, vehicle {id, customerId, year, make, model, engine, vin}); `/api/shop/<shop>/repair-order/<roId>/estimate`
  (jobs[] {name, authorized true/false/null, parts[] {partNumber, name, brand, quantity}}). BG parts are typed like `BG115`,
  `BG75132` (751 + size), `BG31553R`, `BGPG01-N1Q1`, kits `BGKF65-N1TD`, `BG6600`. `/api/search/shop/<shop>?q=<RO#>` →
  `entities.repairOrders.items[]` with `id` and `roNumber.value` (an object, not a number). Client page: `/admin/shop/<shop>/customers/<id>`.

## Inspection & maintenance rules (inspection helper + any write-ups)
- Recommendations are based on mileage/age/service history only — the script can't see the vehicle. Keep a tech's own visual finding; add history below it.
- Write for a client who doesn't know cars: personal, plain, polished. Cite the interval ("Ford recommends replacing the engine air filter every 30,000 miles"; shop standards say "We recommend…").
- No-record phrasing: "We don't have a record of X… Unless it has been serviced since then, we recommend Y to <benefit>." Never "well past due"/"overdue" — Carfax isn't complete.
- Praise good maintenance history. For items not due yet, say when last done and when next due. Multiple items on one line → one bullet each.
- Sources: Carfax first, then our own Tekmetric Job History. Vehicle-specific factory intervals beat generic rules.
- Shop standards: transmission fluid every 30,000 mi; radiator hoses 10 years or 100,000 mi; drive (serpentine/accessory) belt 90,000–100,000 mi (recommend at 90k).
- Over 150,000 mi with no transmission service on record: recommend a drain-and-fill, **never a flush**.
- Brake fluid: shop uses BG DOT4. If the vehicle calls for DOT3, leave BG out of the brake fluid recommendation.
- Cabin air filter always includes the BG Frigi-Fresh treatment.
- Tires: ≤2/32" red; 3/32" yellow + recommend replacement; 4/32" yellow, plan to replace soon.
- Brake pads (front/rear only): ≤2 mm red, replace now; 3 mm yellow + recommend replacement.
- BG Lifetime Protection Plan: plan set by mileage at the FIRST BG service per system — Plan 1 ≤50,000, Plan 2 ≤75,000; over 75,000 not eligible,
  except a gas engine starting with a BG Dynamic Engine Restoration (Plan 2, 75,001–125,000, engine & fuel only). Vehicle ≤20 years old.
  Next due: fuel services every 15,000 mi; other maintenance services every 30,000 mi; engine at the oil interval (5,000 gas / 7,500 diesel). 500-mile grace.
  (That's what the printed delivery sheet says, and it stays that way: owner's choice 12/30 to keep the engine at +5,000 on the sheet. The BG plan reminders use BG's own certificate intervals in `BG_INTERVALS` instead, see below.)
  Don't tick the plan box if the vehicle isn't eligible. Shop KF65 induction kit = BG 261 + 44K (208) = "Fuel System Service".
- Oil sticker: 6 months and +5,000 mi (diesel +7,500), DYMO "LUBE STICKER" label (Small30334).

## BG plan reminders (tekmetric-bg-lpp 1.8+)
- Owner's spec 12/30. Nothing is ever sent to a client automatically: advisors copy the text and send it themselves.
- `BG_INTERVALS` (from BG LPP certificate R37, Jan 1 2027) + `BG_KITS` live in the `// ===== BG plan rules` block. Mileage only,
  no time limit, each system (engine, fuel, trans, cooling, ps, dl, brake) has its own clock. Services are worked out from the
  BG part numbers on the RO's approved jobs, pooled with quantities, biggest service first, one service per system per RO,
  a part used once isn't reused (KF65 + 115/109/208 → Fuel System Service + Engine Performance).
  Where the owner's 12/30 list and the certificate differ, the certificate wins: Engine Plus is 10,000 for diesel too.
- Due = odometer at the last BG service for that system + its interval (Engine Performance 12,500 with BG oil 737/729 gas,
  716/737 diesel; DER is a one-time entry service, next engine service 10,000 later). Last chance = due + 500.
  Est. miles = last reading + miles/day from the two most recent BG Plans readings (different days), else Options
  "Default miles per month" (1,000). An open RO's real odometer beats the estimate. Status: coming due (within 1,500),
  due now (past due, inside grace), lapsed (past grace; the list shows only the last 3,000 miles of lapsed).
- Plan per system from the first BG service in it (BG Plans rows + the `first` the button saves from Job History):
  ≤50,000 Plan 1, ≤75,000 Plan 2, gas with DER ≤125,000 Plan 2 (engine/fuel), over 20 years old not eligible, CVT needs MY2014+.
  Plan 2 shows "coverage starts at <first + 1,000>" until then.
- The list reads ONLY the BG Plans tab (no Tekmetric reports in the background). The RO banner and "Open"/first-name fill
  read the open RO's own JSON (above). "Mark called" = `bgcall` row; hides the line 14 days (Options).
- Settings on the extension Options page; in Tampermonkey the defaults apply (no settings page there).

## Appointment reminders (tekmetric-appt-reminders 1.8)
- Owner's spec 12/30 (no Tekmetric Marketing). Nothing is ever sent automatically: "Text" only types the reminder into
  Tekmetric's texting box, the advisor presses Send. Never text a real client while testing (only the owner's test client).
- Banner: plain in-page clock check once a minute (owner's choice 12/30: no `chrome.alarms`, so no new `alarms`
  permission), from Options "time" (default 14:00) on Options "days" (Mon–Fri). It reads only the Reminders tab.
  Batch name `forDate` = the next day after today, skipping Sunday (same on every PC); `days` on the list: Mon–Thu = tomorrow,
  Friday = Monday (owner 12/30: closed Saturdays; Options can add Saturday), Saturday = Monday.
- **No lock since 1.8** (owner 12/30: "take all the safeguards out", one office). Any advisor can open the list any time.
  `batchState` gives: `sent` (by appointmentId, who + when; re-read before each Text and every 20 s), `others` (who else has
  the list open: a `claim` row is now an "I'm in the list" check-in, posted on opening and every 2 min while the list is
  open; younger than 5 min = in; timed by `time` from the PCs' clocks, since the Form timestamp is the sheet's time zone,
  2 h behind Texas), `done`. Double check: before typing, Text looks at the client's thread (All Messages bubbles); if the
  reminder is already there (same text, or "scheduled with us" + the time + the vehicle) it types nothing and offers
  "Mark sent" (`how:'thread'`) / "Text anyway". `done` is posted by whichever PC sees everybody sent. An empty list never
  posts `done` by itself: the advisor clicks "Nothing to send" (`how:'nothing'`). `done` rows with total 0 and no
  `how:'nothing'` are ignored (1.0–1.3 posted those by mistake on 12/30, incl. a real one for 2026-12-31 at 11:58).
  Banner: all sent (green) / "Christian is in the reminders now" / "not finished (N sent so far)" / "haven't been sent".
  The calendar can take >10 s to draw its boxes: readDay waits up to 25 s.
- The list: `/admin/shop/<id>/appointments?view=day&dayViewResource=DEFAULT&date=YYYY-MM-DD` opens Day view on that date
  (one page load per day; the run is in sessionStorage `sar-rem-run`, this tab only). Skip ARRIVED, CANCELED, NO_SHOW, and clients with
  no `phone[]` entry with `textable: true` (the phone `type` is free text like "Victoria (Daughter)", not mobile/landline).
  Number (owner 12/30: "primary" is often wrong, e.g. his own record): the newest "To: (xxx) xxx-1234" in the All Messages thread
  if it is a textable number, else the only textable one, else a "Text …1234" button per number. The texting panel's arrow by the name
  opens a menu (`li[role=menuitem]` per number + "All Messages"); the script picks the number there before typing.
- Test mode: localStorage `sar-rem-test` = '1' (rows get `test:true`, only test rows are read), `sar-rem-testrun` = a label
  added to forDate for a fresh round, sessionStorage `sar-rem-pc` = pretend to be another PC. Remove them after testing.

## Vendors
Tires: U.S. AutoForce (shop.usautoforce.com) and NTW (order.ntw.com). Parts via PartsTech. Brakes DFC. Batteries O'Reilly Super Start only.

## Open items
- Inspection helper only fills the regular DVI template. The Diesel Vehicle Inspection and Used Vehicle Pre-Purchase
  Inspection templates aren't mapped yet. It also only uses the first inspection on the RO.
- Follow Up, Tire Lookup and BG LPP were turned on for Tyler (`12649`) on 12/15; not yet tried on a real Tyler RO.
- Oil Sticker button is hidden at Tyler (Longview only, `SHOPS = ['10130']`) since 12/15 — Tyler uses its own sticker system.
  Turn it back on there only if the owner asks (it would also need a Tyler printer setup).
- Not yet confirmed on a real RO: BG LPP with real approved BG jobs, the Customer Concern save with the PDF attached,
  and the oil sticker's "Next oil change due" concern.
- BG diesel sheet in `bg/` may be BG's sample version. The gas one was replaced with the real one on 12/15. Ask the owner
  for the real diesel sheet.
- Tire Lookup copies flotation sizes as `35125020`. Confirm the format U.S. AutoForce and NTW want in their search boxes.
- How to test: use Claude in Chrome on a real Tekmetric page and load the script from the GitHub API (raw) with stubs
  for the `GM_` functions. Never click Save/Send/Authorize on an RO. Cancel any dialog you open.
- Inspection helper used to be edited in a separate chat. From now on all edits happen here. Always pull before editing.
- BG LPP records and Follow Up notes live in the `Sticker Requests` tab with the oil sticker requests. The tab never shrinks,
  and the sticker printer downloads all of it every 8 s. BG LPP now reads the `BG Plans` formula tab instead (12/30);
  Follow Up and the printer still read `Sticker Requests`.
- BG plan reminders, to confirm: BG6600 "Transmission kit (cleaner/conditioner)" is counted as 106 + 310 (ask BG/owner);
  "Mark called", the banner and a real `bgplan` row not yet tried with the live Form on a real RO (tested 12/30 with the Form stubbed).
- Appointment reminders: "Text" + the sent detection confirmed 12/30 on a real send to the owner's own record
  (Joshua Spraggins, 2018 F-150, number …5354; his "primary" …3315 is wrong). Started from Week view: fine. The lock was tested
  12/30 with two tabs posing as two PCs (test rows; the lock was removed in 1.8, owner 12/30); owner skipped the two-Chrome-profile test (12/30: everyone who
  sends reminders works in the same office). Merged to `main` 12/30 together with the BG plan reminders.
- Hours tally is saved per shop (`jms-tv-hours-cache3-<shop id>`) since 12/15; Tech Board Hours and TV Mode share it.
