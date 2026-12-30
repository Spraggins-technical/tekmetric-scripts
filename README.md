# Spraggins Auto Repair — Tekmetric scripts

Tampermonkey add-ons for Tekmetric at SAR1 (Longview) and SAR2 (Tyler).
Once a script is installed from a link below, it **updates itself** from here (Tampermonkey checks about once a day).

## ⭐ Spraggins Toolkit — one script for everything (recommended)

**[Install Spraggins Toolkit](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/spraggins-toolkit.user.js)**. It has every script below in one install, and you pick what each computer uses.

1. Set up Tampermonkey (steps 1–2 under "First time on a computer" below).
2. Click the install link above. Tampermonkey opens a tab: click **Install**.
3. **Remove the old separate scripts** on that computer: Tampermonkey icon → **Dashboard**, then click the trash can next to each `Tekmetric - …` script. If you skip this, those features run twice.
4. Open Tekmetric. The **Toolkit settings** window opens by itself the first time. Click the button for that computer's job, or tick boxes yourself, then click **Save and reload**:

| Preset | Turns on |
|---|---|
| **Advisor** | Follow Up, Review, Tires, Tire to Estimate, BG LPP, Oil Sticker – send button, Advisor Nudges, Tech Board Hours, Appointment Reminders |
| **Tech** | Inspection Helper, Oil Sticker – send button |
| **TV PC** | TV Mode, Oil Sticker – PRINTER (only the PC with the DYMO) |
| **Hunter PC** | Alignment button |
| **Announcer PC** | New Vehicle Announcer, Sheet Announcer |
| **Payroll** | Payroll Tally |

To change it later: Tampermonkey icon → **Toolkit settings**. The choice is saved on that computer only. The Toolkit updates itself the same way the separate scripts do.

> The separate scripts below still work and still update. Use either the Toolkit or the separate scripts on a computer, not both for the same feature.

## 🧩 Chrome extension: Spraggins Shop Tools (being tested)

The `extension/` folder is the same Toolkit as a Chrome extension (no Tampermonkey needed). Same features, same presets;
the settings are the extension's **Options** page (puzzle-piece icon → Spraggins Shop Tools → ⚙ Toolkit settings).
Don't run it on a computer together with Tampermonkey's Toolkit, or every feature runs twice.

- After changing a script: run `build-toolkit.ps1` as usual, then `powershell -ExecutionPolicy Bypass -File .\extension\build-extension.ps1`.
- For the Chrome Web Store: `powershell -ExecutionPolicy Bypass -File .\extension\make-zip.ps1` makes `spraggins-tools.zip`.
- What it stores and sends: [extension/PRIVACY.md](extension/PRIVACY.md).

## First time on a computer

1. Install the **Tampermonkey** extension (Chrome Web Store or Edge Add-ons).
2. Turn on extension access for it:
   - Chrome: go to `chrome://extensions`, turn on **Developer mode** (top right). If Tampermonkey's **Details** page has an **Allow User Scripts** switch, turn that on too.
   - Edge: go to `edge://extensions` and turn on **Developer mode**.
3. Click the **Install** link for each script that computer needs (below). Tampermonkey opens a tab — click **Install**.
4. Refresh Tekmetric.

> Already have an older copy from the flash drive? Installing from these links replaces it, and from then on it updates by itself.

## Scripts

| Script | Which computer | Install |
|---|---|---|
| **Inspection Helper** — History Checkover (Carfax + Job History + maintenance schedule, BG plan check, recalls) and Quick Measurements (tires, pads, plugs); photo check: "Mark Complete" is stopped with a flashing banner while a yellow or red line has no picture (✕ on the banner lets it through) | Any computer used to write up inspections | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-inspection-helper.user.js) |
| **Advisor Nudges** — flashes estimates sent/viewed with no answer and "Waiting on Customer" ROs | Every advisor computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-advisor-nudges.user.js) |
| **Tech Board Hours** — billed / total hours beside each tech's name and the shop total on the regular Tech Board | Any computer that uses the Tech Board | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tech-board-hours.user.js) |
| **TV Mode** — shop TV: Tech Board, weekly hours, bonus bars, lunch goal, Shop Board notes, new-vehicle announcements | The shop TV computer only | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tv-mode.user.js) |
| **New Vehicle Announcer** — chime + "Josh. New vehicle. Client waiting. …" | An announcement PC with speakers (NOT the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-new-vehicle-announcer.user.js) |
| **Sheet Announcer** — reads out new rows typed in the Shop TV Board sheet — "Announce" tab for Longview, "Announce Tyler" for Tyler | The announcement PC (NOT the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sheet-announcer.user.js) |
| **RO Status Announcer** — watches the Job Board and plays a soft chime when an RO's label changes: one tone = Ready For Q/C, two tones = Finished checking (no voice) | The office PC (Tech Board or Job Board open) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-status-announcer.user.js) |
| **Oil Sticker** — "🖨 Oil Sticker" button on every Longview RO (hidden at Tyler): next oil change date (+6 months) and mileage (+5,000, diesel +7,500), sent to the sticker printer | Every shop computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-oil-sticker.user.js) |
| **Sticker Printer** — prints the stickers on the DYMO LabelWriter (uses DYMO Connect; never the normal printer) | ONLY the computer with the DYMO (the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sticker-printer.user.js) |
| **Payroll Tally** — billed vs total hours per tech for payroll, with Print / Excel / CSV | The computer that does payroll | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-payroll-tally.user.js) |
| **Follow Up** — "📞 Follow Up" call list from the Declined Jobs report: biggest dollars first, phone lookup, shared "Called" + note (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-follow-up.user.js) |
| **Appointment Reminders** — weekday afternoons a banner on every Tekmetric tab reminds the advisors to text tomorrow's clients (Friday: Monday). "Send reminders" lists tomorrow's appointments; "Text" opens Tekmetric's texting box with the reminder typed in, the advisor presses Send. Only one advisor works the list at a time (Longview + Tyler; see below) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-appt-reminders.user.js) |
| **Ask for a Review** — "⭐ Review" button on the RO types a thank-you + Google review link into the Chat (advisor presses Send) (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js) |
| **Tire Lookup** — "🛞 Tires" button on the RO: copies the tire size and opens U.S. AutoForce / NTW (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js) |
| **Tire to Estimate** — "➕ Add to Tekmetric" on each tire at U.S. AutoForce / NTW: back on the RO it fills a Tires line in the open job (brand, model, part #, size, load/speed, UTQG, warranty, qty, cost); the advisor clicks SAVE. Start from the 🛞 Tires button (needs Tire Lookup) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-to-estimate.user.js) |
| **BG LPP Sheet + BG plan reminders** — "🛡 BG LPP" button fills in the BG LPP Active Delivery Sheet (gas/diesel) from today's BG jobs, ready to print, and logs the plan to the "BG Plans" tab. "📋 BG Plans" lists the plan vehicles coming due so advisors can call or text the client, and a BG plan vehicle's RO shows what's due at the top (Longview + Tyler; see below) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js) |
| **Alignment Results** — "📐 Alignment" button: on the open RO, pick the Hunter alignment printout (PDF) and it is added to that RO as a Customer Concern "Alignment results" with a plain-English description in the Finding and the PDF (see below) | The Hunter alignment computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js) |

Notes
- BG LPP Sheet uses the blank BG sheets in the `bg` folder of this repository — don't rename or delete them.
- The announcers need one click on the Tekmetric page after it opens (Chrome blocks sound until then), unless Chrome is started with `--autoplay-policy=no-user-gesture-required`.
- Don't put the New Vehicle Announcer on the TV computer — TV Mode already announces.
- Sticker Printer: keep a Tekmetric page open on the DYMO computer (TV mode is fine). Test it from the Tampermonkey icon → "Print a test sticker".
  If the DYMO can't be found, nothing prints and a red bar on that computer says why (DYMO Connect not running, or no LabelWriter plugged in). Since 1.1 it never falls back to the normal printer.

## BG plan reminders (part of BG LPP)

Keeps track of every BG Lifetime Protection Plan vehicle and shows which BG services are coming due, so an advisor can call or
text the client before a system loses coverage. **Nothing is ever sent by itself**: the advisor copies the text and sends it.

- **Recording**: every time "🖨 Make the sheet" runs, one row goes to the **BG Plans** tab of the Shop TV Board sheet (through
  the same Google Form as Follow Up and the oil stickers): shop, RO #, Tekmetric client/vehicle id, VIN, year/make/model,
  engine, gas/diesel, date, odometer, the BG part numbers on the approved jobs, the services they make, and the advisor.
  No client names, phone numbers or emails (the sheet is shared by link).
- **📋 BG Plans** (Tools box, after Review): one line per vehicle with every system that's due now, coming due or recently
  lapsed, the estimated miles and the last BG RO #. Longview / Tyler / Both. Buttons: **Open** (last RO), **Copy text**
  (the client's first name is filled in when that vehicle's RO is open, otherwise `{first}` is left to type over),
  **Mark called** (both shops see "called 12/28 by Christian"; the line hides for 14 days).
- **Banner on the RO**: "BG LPP: Transmission due at 92,000 (car at 91,400). Engine due at 94,200." Display only.
- **Due math**: due = odometer at the last BG service for that system + its interval; last chance = due + 500 (BG grace).
  Estimated miles = last BG visit's odometer + the car's own average from its last two BG visits (or the Options setting
  "Default miles per month", 1,000). On an open RO the real odometer is used. Coming due = within 1,500 miles.
- **Intervals** come from the BG certificate R37 (Jan 1 2027) and live in one table, `BG_INTERVALS`, in
  `tekmetric-bg-lpp.user.js`, with `BG_KITS` for kits we buy as one part (KF65 = 261 + 208). When BG changes the certificate,
  change that table, then open `tests/bg-plans-test.html` in Chrome (after `build-extension.ps1`) to check the math.
- **Settings and the one-time import** of plans sold before this feature: the extension's Options page, "BG plan reminders".
  Paste one line per RO: `RO#, date, miles, BG part numbers, vehicle` (VIN last if you have it).
- The **BG Plans** tab is a formula: it copies the BG rows out of "Sticker Requests". Don't type in it, and don't delete rows
  in "Sticker Requests".

## Alignment results: Hunter machine → Tekmetric

Everything happens on the Hunter computer. There's no shared folder, helper or TV computer involved.

### Hunter / WinAlign computer (one time)

1. Do **First time on a computer** (above) on the Hunter computer: Tampermonkey, then Developer mode.
2. Install the **Spraggins Toolkit**. In **Toolkit settings**, pick the **Hunter PC** preset (or tick **Alignment button (Hunter PC)**), then click **Save and reload**. You can also install the separate **Alignment Results** script from the table above instead.
3. Sign in to Tekmetric in Chrome on that computer and leave it open. The **⠿ Tools** box shows a purple **📐 Alignment** button whenever an RO is open.
4. Make the folder `C:\Alignments`.

### Every alignment

1. In WinAlign, print the **Before / Current Measurements** page. Choose **Microsoft Print to PDF** and save it in `C:\Alignments`. Any file name is fine.
2. In Tekmetric, open the vehicle's RO, click **📐 Alignment** and pick the PDF. It goes on the RO that's open, so check you're on the right one.
3. The script reads the measurements and adds a Customer Concern **"Alignment results"** with the description in its Finding and the PDF attached, then shows **✔ Alignment added to RO …** in green.
   - If the RO is posted or the PDF can't be read, it shows a **red message** and attaches nothing. Add that one by hand.
   - Picking the same PDF again is safe. It sees the concern is already there and doesn't add it twice.

> Used the old version (shared folder + "Send alignment" button)? Run [`alignment/Remove old alignment setup.bat`](alignment/Remove%20old%20alignment%20setup.bat) on each computer where you ran a setup. It removes the share, the helper and the old desktop button.

## Updating a script (admin)

1. Make the change and **raise the `@version` number** at the top of the script (e.g. 2.6 → 2.7). Keep the `@updateURL` / `@downloadURL` lines.
2. In this repository click **Add file → Upload files**, drop the file in (same file name), and click **Commit changes**.
3. Every computer picks it up within about a day. To get it right away on one computer: Tampermonkey icon → **Dashboard** → **Installed Userscripts** → **Check for userscript updates**.

## Appointment reminders

We don't have Tekmetric Marketing, so an advisor texts tomorrow's clients. **Nothing is ever sent by itself**: the advisor
presses Send in Tekmetric's own texting box for every text.

- **Banner**: from 2:00 PM Mon–Fri (Options page: time, days, wording) every Tekmetric tab at the shop shows
  "Tomorrow's appointment reminders haven't been sent. [Send reminders]". While somebody has the list open it says
  "Christian is in the reminders now (3 sent)", and when everybody got one "Tomorrow's reminders are all sent (12)".
  On Friday the list is Monday (we are closed Saturdays; Options can add Saturday).
  The banner is a plain clock check in the page once a minute: no background alarm, and it reads only the Reminders tab.
- **The list**: "Send reminders" opens the target day on the Appointments calendar in this tab and reads the appointments
  on it: time, client first name, vehicle, and to send / sent by … / skipped (arrived, canceled, no-show, no phone with
  texting on). **Text** opens that client's texting box (the calendar pop-up's Message button) with the reminder typed in.
  It texts the number the client was last texted at; with two numbers and no texts yet the advisor picks one.
  The line turns "sent" when the message appears in the thread; **Mark sent** is there if it doesn't.
  "📨 Reminders" in the Tools box opens it any time.
- **Anyone can work the list** (no lock): each text posts a `sent` row, so every open list shows "sent · Christian 2:14"
  within 20 seconds, and the top of the list says who else has it open right now. Double check: before typing, **Text**
  looks at the client's conversation; if the reminder is already there it types nothing and offers **Mark sent** or
  **Text anyway**.
- **What goes in the sheet** (Reminders tab, through the same Google Form): appointment ID numbers, shop, date, the
  advisor's first name, the time, and a random id for the computer. No client names or phone numbers.
