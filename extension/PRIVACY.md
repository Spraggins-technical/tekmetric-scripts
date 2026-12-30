# Spraggins Shop Tools — privacy note

This extension is made by Spraggins Auto Repair (Longview and Tyler, TX) for its own staff. It only runs on
Tekmetric (shop.tekmetric.com) and the U.S. AutoForce (shop.usautoforce.com) and NTW (order.ntw.com) tire sites,
using the shop's own logins. It has no ads, no tracking and no analytics, and it sends nothing to the extension's maker.

## What it reads
- **Tekmetric pages and data**, with the shop's own login: repair orders, inspections, estimates and job history,
  the Job Board and Tech Board, the Appointments calendar, and reports (declined jobs, technician hours). This is used to fill in forms on screen,
  count hours, and build the follow-up and appointment reminder lists.
- **U.S. AutoForce and NTW pages**: the tire picked on screen (brand, model, part number, size, cost), to add it to a Tekmetric estimate.
- **The shop's Google Sheet** (docs.google.com): TV notes, announcements, oil sticker requests, follow-up notes and
  BG plan records, and which appointment reminders were sent.
- **Alignment printouts** (PDF files a technician picks on this computer), to write up the alignment results.
- **Blank BG delivery sheet PDFs**, which are included inside the extension (nothing is downloaded).

## What it sends, and where
- **Tekmetric**: the text and PDFs it fills into a repair order (customer concerns, inspection findings, chat
  messages, appointment reminder texts, tire lines). Nothing is saved to a repair order, and no chat or text message is sent, unless an employee
  clicks Save or Send.
- **The shop's Google Form** (docs.google.com), which writes to the shop's Google Sheet:
  - oil sticker requests: shop, RO number, due date, due mileage
  - follow-up call notes: shop, RO number, called yes/no, the note typed
  - BG Lifetime Protection Plan records (the "BG Plans" tab): RO numbers, vehicles and mileage only — shop, RO number,
    Tekmetric client and vehicle id numbers, VIN, year/make/model, engine, gas or diesel, date, odometer, BG part numbers,
    services and next-due miles, and the employee's name. No client names, phone numbers or emails.
  - BG plan "called" notes: shop, RO number, which vehicle, the employee's first name and the date
  - appointment reminders: shop, date, Tekmetric appointment id numbers, the employee's first name, the time, and a random
    id for the computer (so two advisors don't text the same client). No client names or phone numbers.
- **This computer** (https://127.0.0.1 / https://localhost): oil sticker labels to the DYMO Connect label-printer software.

Nothing is sent anywhere else. Alignment printouts go only onto the repair order in Tekmetric.

## What it stores (on this computer only)
- Which tools this computer uses, the BG plan reminder settings and the appointment reminder settings and wording (Chrome extension storage).
- A tire picked on a tire site and the repair order it's for, until it's added to the estimate or expires.
- Small working notes in the Tekmetric page's own browser storage: tool-dock position, hours tallies, follow-up list
  settings, BG plan next-due miles, alignment printouts waiting to be attached, shop TV settings. While an advisor works the
  appointment reminder list, the clients' first names, vehicles and appointment times stay in that browser tab only.

The PDF tools it uses (pdf-lib and Mozilla pdf.js) and the blank BG sheets are included in the extension. It does not load code from the internet.

Questions: Spraggins Auto Repair, Longview, TX.
