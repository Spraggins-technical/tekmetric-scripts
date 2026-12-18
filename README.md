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
| **Advisor** | Follow Up, Review, Tires, BG LPP, Oil Sticker – send button, Advisor Nudges, Tech Board Hours |
| **Tech** | Inspection Helper, Oil Sticker – send button |
| **TV PC** | TV Mode, Oil Sticker – PRINTER (only the PC with the DYMO), Alignment results |
| **Announcer PC** | New Vehicle Announcer, Sheet Announcer |
| **Payroll** | Payroll Tally |

To change it later: Tampermonkey icon → **Toolkit settings**. The choice is saved on that computer only. The Toolkit updates itself the same way the separate scripts do.

> The separate scripts below still work and still update. Use either the Toolkit or the separate scripts on a computer, not both for the same feature.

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
| **Oil Sticker** — "🖨 Oil Sticker" button on every Longview RO (hidden at Tyler): next oil change date (+6 months) and mileage (+5,000, diesel +7,500), sent to the sticker printer | Every shop computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-oil-sticker.user.js) |
| **Sticker Printer** — prints the stickers on the DYMO LabelWriter (uses DYMO Connect; backup: Chrome printing) | ONLY the computer with the DYMO (the TV computer) | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-sticker-printer.user.js) |
| **Payroll Tally** — billed vs total hours per tech for payroll, with Print / Excel / CSV | The computer that does payroll | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-payroll-tally.user.js) |
| **Follow Up** — "📞 Follow Up" call list from the Declined Jobs report: biggest dollars first, phone lookup, shared "Called" + note (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-follow-up.user.js) |
| **Ask for a Review** — "⭐ Review" button on the RO types a thank-you + Google review link into the Chat (advisor presses Send) (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-review-request.user.js) |
| **Tire Lookup** — "🛞 Tires" button on the RO: copies the tire size and opens U.S. AutoForce / NTW (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-tire-lookup.user.js) |
| **BG LPP Sheet** — "🛡 BG LPP" button fills in the BG LPP Active Delivery Sheet (gas/diesel) from today's BG jobs, ready to print, and shows what's coming due next visit (Longview + Tyler) | Advisor computers | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-bg-lpp.user.js) |
| **Alignment Results** — adds each Hunter alignment printout to the vehicle's open RO as a Customer Concern "Alignment results" with a plain-English description and the PDF (see the setup below) | ONLY the TV computer | [Install](https://raw.githubusercontent.com/Spraggins-technical/tekmetric-scripts/main/tekmetric-alignment.user.js) |

Notes
- BG LPP Sheet uses the blank BG sheets in the `bg` folder of this repository — don't rename or delete them.
- The announcers need one click on the Tekmetric page after it opens (Chrome blocks sound until then), unless Chrome is started with `--autoplay-policy=no-user-gesture-required`.
- Don't put the New Vehicle Announcer on the TV computer — TV Mode already announces.
- Sticker Printer: keep a Tekmetric page open on the DYMO computer (TV mode is fine). Test it from the Tampermonkey icon → "Print a test sticker".
  If DYMO Connect can't be reached it prints through Chrome instead — add `--kiosk-printing` to that computer's Chrome startup shortcut and make the DYMO (30334 labels) the default printer so nothing pops up.

## Alignment results: Hunter machine → Tekmetric

After an alignment, the tech sends the printout from the Hunter computer. The TV computer finds the vehicle's open RO by VIN and adds a new Customer Concern called **"Alignment results (date)"**. The concern holds a plain-English write-up for the client, with the PDF attached. The TV then shows **"✔ Alignment added to RO 42514 – 2009 Subaru Forester"**.

The TV computer never guesses. If anything is unclear, it shows a **red alert** on the TV and attaches nothing:
- no VIN on the printout
- no open RO for that vehicle
- more than one open RO for that vehicle
- the RO is posted

When that happens, add the PDF by hand. You'll find it in `C:\AlignInbox\Problem` on the TV computer.

### TV computer (one time)

> **Shortcut:** put [`alignment/Setup TV PC for alignments.bat`](alignment/Setup%20TV%20PC%20for%20alignments.bat) and `tv-alignment-helper.ps1` in the same folder, for example on a USB drive. Double-click the .bat on the TV computer and click **Yes** when Windows asks. It does steps 1–4 and shows the computer's name. Then do steps 5–7 by hand.

1. **Make the inbox folder and share it.**
   - Create the folder `C:\AlignInbox`.
   - Right-click it → **Properties** → **Sharing** → **Advanced Sharing** → tick **Share this folder**, and set the share name to `AlignInbox`.
   - Click **Permissions**, give **Everyone** **Change**, then click **OK** twice.
2. **Copy the helper.** Make the folder `C:\Spraggins`. Save [`alignment/tv-alignment-helper.ps1`](alignment/tv-alignment-helper.ps1) into it: open the file on GitHub, click **Download raw file**, then move it there.
3. **Start the helper with Windows.**
   - Press **Win + R**, type `shell:startup` and press Enter.
   - Right-click in that folder → **New → Shortcut**, and paste this as the location:
     `powershell.exe -WindowStyle Hidden -ExecutionPolicy Bypass -File "C:\Spraggins\tv-alignment-helper.ps1"`
   - Name it **Alignment helper**, then double-click it once to start it now.
4. **Check the helper is running.** In Chrome, open `http://127.0.0.1:8770/ping`. It should say `"ok":true`.
5. **Turn on the Tampermonkey script.** Either go to **Toolkit settings** and tick **Alignment results (TV PC only)** (it's in the **TV PC** preset), or use the separate **Alignment Results** install link above.
6. **Open the alignment tab.** Open a **second** Chrome tab at `https://shop.tekmetric.com/admin/shop/10130/repair-orders#alignment-tab` (for Tyler, use `12649` instead of `10130`).
   - Leave it open behind the TV tab.
   - A small gray tag in its bottom-right corner should say **"📐 Alignment tab — waiting for printouts"**.
   - Never use this tab for anything else. It opens ROs by itself.
7. **Keep Chrome from putting the tab to sleep.** Go to `chrome://settings/performance` → **Always keep these sites active** → **Add** → `shop.tekmetric.com`.
8. **Write down the TV computer's name.** It's under **Settings → System → About → Device name**. You'll need it on the Hunter computer.

### Hunter / WinAlign computer (one time)

> **Shortcut:** set up the TV computer first. Then put [`alignment/Setup Hunter PC for alignments.bat`](alignment/Setup%20Hunter%20PC%20for%20alignments.bat) and `Send alignment to Tekmetric.bat` in the same folder, for example on a USB drive. Double-click the setup on the Hunter computer and type the TV computer's name. It does steps 1–5 and doesn't need administrator rights.

1. **Make the save folder.** Create the folder `C:\Alignments`.
2. **Copy the send button.** Save [`alignment/Send alignment to Tekmetric.bat`](alignment/Send%20alignment%20to%20Tekmetric.bat) into `C:\Spraggins`.
3. **Point it at the TV computer.**
   - Right-click the file → **Edit**.
   - In the line `set "DEST=\\TV-PC\AlignInbox"`, change `TV-PC` to the TV computer's name.
   - Save and close.
4. **Put the button on the desktop.** Right-click the file → **Show more options** → **Send to → Desktop (create shortcut)**.
5. **Test the connection.** In File Explorer, type `\\<TV computer name>\AlignInbox` in the address bar. It should open the folder.

### Every alignment

1. In WinAlign, print the **Before / Current Measurements** page. Choose **Microsoft Print to PDF** and save it in `C:\Alignments`. Any file name is fine.
2. Double-click **Send alignment to Tekmetric** on the desktop.
3. Within about a minute, the TV shows **✔ Alignment added to RO …** in green, or a red alert explaining why it didn't.

## Updating a script (admin)

1. Make the change and **raise the `@version` number** at the top of the script (e.g. 2.6 → 2.7). Keep the `@updateURL` / `@downloadURL` lines.
2. In this repository click **Add file → Upload files**, drop the file in (same file name), and click **Commit changes**.
3. Every computer picks it up within about a day. To get it right away on one computer: Tampermonkey icon → **Dashboard** → **Installed Userscripts** → **Check for userscript updates**.
