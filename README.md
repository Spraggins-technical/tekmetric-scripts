# Spraggins Auto Repair — Tekmetric scripts

Tampermonkey add-ons for Tekmetric at SAR1 (Longview) and SAR2 (Tyler).
Once a script is installed from a link below, it **updates itself** from here (Tampermonkey checks about once a day).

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
| **Sheet Announcer** — reads out new rows typed in the "Announce" tab of the Shop TV Board sheet | The announcement PC (NOT the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sheet-announcer.user.js) |
| **Oil Sticker** — "🖨 Oil Sticker" button on every RO: next oil change date (+6 months) and mileage (+5,000, diesel +7,500), sent to the sticker printer | Every shop computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-oil-sticker.user.js) |
| **Sticker Printer** — prints the stickers on the DYMO LabelWriter (uses DYMO Connect; backup: Chrome printing) | ONLY the computer with the DYMO (the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sticker-printer.user.js) |
| **Payroll Tally** — billed vs total hours per tech for payroll, with Print / Excel / CSV | The computer that does payroll | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-payroll-tally.user.js) |
| **Follow Up** — "📞 Follow Up" call list from the Declined Jobs report: biggest dollars first, phone lookup, shared "Called" + note (Longview) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-follow-up.user.js) |
| **Ask for a Review** — "⭐ Review" button on the RO types a thank-you + Google review link into the Chat (advisor presses Send) (Longview) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js) |
| **Tire Lookup** — "🛞 Tires" button on the RO: copies the tire size and opens U.S. AutoForce / NTW (Longview) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js) |
| **BG LPP Sheet** — "🛡 BG LPP" button fills in the BG LPP Active Delivery Sheet (gas/diesel) from today's BG jobs, ready to print, and shows what's coming due next visit (Longview) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js) |

Notes
- BG LPP Sheet uses the blank BG sheets in the `bg` folder of this repository — don't rename or delete them.
- Tire Lookup opens two tabs with "Both": if Chrome blocks the second one, click the blocked-pop-up icon in the address bar → **Always allow** for shop.tekmetric.com.
- The announcers need one click on the Tekmetric page after it opens (Chrome blocks sound until then), unless Chrome is started with `--autoplay-policy=no-user-gesture-required`.
- Don't put the New Vehicle Announcer on the TV computer — TV Mode already announces.
- Sticker Printer: keep a Tekmetric page open on the DYMO computer (TV mode is fine). Test it from the Tampermonkey icon → "Print a test sticker".
  If DYMO Connect can't be reached it prints through Chrome instead — add `--kiosk-printing` to that computer's Chrome startup shortcut and make the DYMO (30334 labels) the default printer so nothing pops up.

## Updating a script (admin)

1. Make the change and **raise the `@version` number** at the top of the script (e.g. 2.6 → 2.7). Keep the `@updateURL` / `@downloadURL` lines.
2. In this repository click **Add file → Upload files**, drop the file in (same file name), and click **Commit changes**.
3. Every computer picks it up within about a day. To get it right away on one computer: Tampermonkey icon → **Dashboard** → **Installed Userscripts** → **Check for userscript updates**.
