// Made by build-extension.ps1 from build-toolkit.ps1 - don't edit here.
// Used by the content scripts (loader.js) and the Options page.
const SAR_FEATURES = [
  { id: 'followup', name: 'Follow Up', where: 'admin' },
  { id: 'review', name: 'Review', where: 'admin' },
  { id: 'tires', name: 'Tires', where: 'tires' },
  { id: 'tire2est', name: 'Tire to Estimate (on with Tires)', where: 'tires', with: 'tires' },
  { id: 'bglpp', name: 'BG LPP', where: 'admin' },
  { id: 'oil', name: 'Oil Sticker – send button (any PC)', where: 'admin' },
  { id: 'printer', name: 'Oil Sticker – PRINTER (DYMO PC only)', where: 'tek' },
  { id: 'alignment', name: 'Alignment button (Hunter PC)', where: 'admin' },
  { id: 'nudges', name: 'Advisor Nudges', where: 'admin' },
  { id: 'techhours', name: 'Tech Board Hours', where: 'admin' },
  { id: 'inspection', name: 'Inspection Helper', where: 'admin' },
  { id: 'tvmode', name: 'TV Mode', where: 'admin' },
  { id: 'announcer', name: 'New Vehicle Announcer', where: 'admin' },
  { id: 'sheetann', name: 'Sheet Announcer', where: 'tek' },
  { id: 'statusann', name: 'RO Status Announcer (Q/C, Finished checking)', where: 'admin' },
  { id: 'apptrem', name: 'Appointment Reminders (on with Follow Up)', where: 'admin', with: 'followup' },
  { id: 'payroll', name: 'Payroll Tally', where: 'admin' }
];
const SAR_PRESETS = [
  { name: 'Advisor', ids: ['followup', 'review', 'tires', 'tire2est', 'bglpp', 'oil', 'nudges', 'techhours', 'apptrem'] },
  { name: 'Tech', ids: ['inspection', 'oil'] },
  { name: 'TV PC', ids: ['tvmode', 'printer'] },
  { name: 'Hunter PC', ids: ['alignment'] },
  { name: 'Announcer PC', ids: ['announcer', 'sheetann'] },
  { name: 'Payroll', ids: ['payroll'] }
];