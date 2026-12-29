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
| **Advisor** | Follow Up, Review, Tires, Tire to Estimate, BG LPP, Oil Sticker – send button, Advisor Nudges, Tech Board Hours |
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
| **Inspection Helper** — History Checkover (Carfax + Job History + maintenance schedule, BG plan check, recalls) and Quick Measurements (tires, pads, plugs) | Any computer used to write up inspections | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-inspection-helper.user.js) |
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
| **Ask for a Review** — "⭐ Review" button on the RO types a thank-you + Google review link into the Chat (advisor presses Send) (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js) |
| **Tire Lookup** — "🛞 Tires" button on the RO: copies the tire size and opens U.S. AutoForce / NTW (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js) |
| **Tire to Estimate** — "➕ Add to Tekmetric" on each tire at U.S. AutoForce / NTW: back on the RO it fills a Tires line in the open job (brand, model, part #, size, load/speed, UTQG, warranty, qty, cost); the advisor clicks SAVE. Start from the 🛞 Tires button (needs Tire Lookup) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-to-estimate.user.js) |
| **BG LPP Sheet** — "🛡 BG LPP" button fills in the BG LPP Active Delivery Sheet (gas/diesel) from today's BG jobs, ready to print, and shows what's coming due next visit (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js) |
| **Alignment Results** — "📐 Alignment" button: on the open RO, pick the Hunter alignment printout (PDF) and it is added to that RO as a Customer Concern "Alignment results" with a plain-English description in the Finding and the PDF (see below) | The Hunter alignment computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js) |

Notes
- BG LPP Sheet uses the blank BG sheets in the `bg` folder of this repository — don't rename or delete them.
- The announcers need one click on the Tekmetric page after it opens (Chrome blocks sound until then), unless Chrome is started with `--autoplay-policy=no-user-gesture-required`.
- Don't put the New Vehicle Announcer on the TV computer — TV Mode already announces.
- Sticker Printer: keep a Tekmetric page open on the DYMO computer (TV mode is fine). Test it from the Tampermonkey icon → "Print a test sticker".
  If the DYMO can't be found, nothing prints and a red bar on that computer says why (DYMO Connect not running, or no LabelWriter plugged in). Since 1.1 it never falls back to the normal printer.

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
