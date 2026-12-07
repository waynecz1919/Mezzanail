/**
 * Mezzanail CNY booking sheet: Google Apps Script web app.
 *
 * Set up once, from the Google Sheet that staff will open:
 *   1. Extensions > Apps Script, paste this file, save.
 *   2. Project Settings > Script Properties, add:
 *        SECRET      a long random string (the website uses the same one)
 *        NOTIFY_TO   the email address that should get each new request
 *   3. Run setupSheets() once (approve the permissions). It builds the Requests and Summary tabs.
 *   4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *      Copy the web app URL. Put the URL and SECRET into the website's environment variables
 *      (CNY_BOOKING_SHEET_WEBHOOK_URL, CNY_BOOKING_SHEET_SECRET). Never paste them in chat.
 *   5. Share the sheet with staff as Viewer so they can see the online booking count.
 *
 * Requests that fail the SECRET check are refused. Staff edit only the Status and Notes columns.
 */

var REQUESTS = 'Requests';
var SUMMARY = 'Summary';
var HEADERS = [
  'Received (MYT)', 'Reference', 'Status', 'Name', 'WhatsApp', 'Customer', 'People', 'Services',
  'Date 1', 'Time 1', 'Date 2', 'Time 2', 'Lucky Draw ticket', 'Ticket status', 'Notes'
];
var COL = { RECEIVED: 1, REFERENCE: 2, STATUS: 3, NAME: 4, PHONE: 5, DATE1: 9, DATE2: 11, TICKET: 13, TICKET_STATUS: 14 };

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(REQUESTS) || ss.insertSheet(REQUESTS);
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#f4ebdd');
  sheet.setFrozenRows(1);
  sheet.getRange('C2:C2000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Confirmed', 'Cancelled', 'Completed'], true).build()
  );
  sheet.getRange('N2:N2000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['reserved', 'activated', 'redeemed', 'expired', 'cancelled'], true).build()
  );
  sheet.getRange('E:E').setNumberFormat('@');
  sheet.getRange('I:I').setNumberFormat('@');
  sheet.getRange('K:K').setNumberFormat('@');
  sheet.getRange('J:J').setNumberFormat('@');
  sheet.getRange('L:L').setNumberFormat('@');

  var summary = ss.getSheetByName(SUMMARY) || ss.insertSheet(SUMMARY);
  summary.clear();
  summary.getRange('A1').setValue('Online booking requests (CNY)').setFontWeight('bold');
  summary.getRange('A3:B3').setValues([['Total requests (not cancelled)', '=COUNTIFS(Requests!C2:C2000,"<>Cancelled",Requests!B2:B2000,"<>")']]);
  summary.getRange('A4:B4').setValues([['New, waiting for confirmation', '=COUNTIF(Requests!C2:C2000,"New")']]);
  summary.getRange('A5:B5').setValues([['Confirmed', '=COUNTIF(Requests!C2:C2000,"Confirmed")']]);
  summary.getRange('A6:B6').setValues([['Lucky Draw tickets reserved or activated', '=COUNTIF(Requests!N2:N2000,"reserved")+COUNTIF(Requests!N2:N2000,"activated")']]);
  summary.getRange('A8').setValue('Requests per date (first or second choice, not cancelled)').setFontWeight('bold');
  summary.getRange('A9').setFormula(
    '=IFERROR(QUERY({FILTER(Requests!I2:I2000,Requests!C2:C2000<>"Cancelled",Requests!I2:I2000<>"");' +
    'FILTER(Requests!K2:K2000,Requests!C2:C2000<>"Cancelled",Requests!K2:K2000<>"")},' +
    '"select Col1, count(Col1) group by Col1 order by Col1 label Col1 \'Date\', count(Col1) \'Requests\'",0),"No requests yet")'
  );
  summary.autoResizeColumns(1, 2);
  ensureSecretNote_();
}

function ensureSecretNote_() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) {
    throw new Error('Add the SECRET script property first (Project Settings > Script Properties).');
  }
}

function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('SECRET');
    if (!secret || body.secret !== secret) return json_({ ok: false, error: 'forbidden' });

    if (body.action === 'counts') out = counts_(body.dates || []);
    else if (body.action === 'hasTicket') out = { ok: true, hasTicket: hasTicket_(String(body.phone || '')) };
    else if (body.action === 'append') out = append_(body.record);
    else out = { ok: false, error: 'unknown action' };
  } catch (err) {
    out = { ok: false, error: 'bad request' };
  }
  return json_(out);
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function requestsSheet_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(REQUESTS);
}

function rows_() {
  var sheet = requestsSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
}

// Online requests per date: a floor on how busy a day is, not the shop's full appointment count.
function counts_(dates) {
  var wanted = {};
  dates.forEach(function (d) { wanted[d] = 0; });
  rows_().forEach(function (row) {
    if (row[COL.STATUS - 1] === 'Cancelled') return;
    [row[COL.DATE1 - 1], row[COL.DATE2 - 1]].forEach(function (d) {
      if (d && wanted.hasOwnProperty(String(d))) wanted[String(d)] += 1;
    });
  });
  return { ok: true, counts: wanted };
}

function hasTicket_(phone) {
  return rows_().some(function (row) {
    var status = row[COL.TICKET_STATUS - 1];
    return String(row[COL.PHONE - 1]).replace(/^'/, '') === phone && row[COL.TICKET - 1] && status !== 'cancelled' && status !== 'expired';
  });
}

function append_(record) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ticketGranted = !!record.ticketCode && !hasTicket_(record.phone);
    var choices = record.choices || [];
    var first = choices[0] || {};
    var second = choices[1] || {};
    var received = Utilities.formatDate(new Date(record.createdAt), 'Asia/Kuala_Lumpur', 'yyyy-MM-dd HH:mm');
    var row = [
      received, record.reference, 'New', record.name, record.phone, record.customerType, record.people,
      (record.services || []).join(', '),
      first.date || '', first.time || '', second.date || '', second.time || '',
      ticketGranted ? record.ticketCode : '', ticketGranted ? 'reserved' : '', ''
    ];
    requestsSheet_().appendRow(row);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  try { notify_(record, ticketGranted); } catch (err) { /* the row is saved; a mail failure must not lose the request */ }
  return { ok: true, ticketGranted: ticketGranted };
}

function notify_(record, ticketGranted) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_TO');
  if (!to) return;
  var choices = (record.choices || []).map(function (c) { return c.date + ' ' + c.time; }).join(' / ');
  var lines = [
    'New CNY online booking request ' + record.reference,
    '',
    'Name: ' + record.name,
    'WhatsApp: ' + record.phone,
    'Customer: ' + record.customerType,
    'People: ' + record.people,
    'Services: ' + (record.services || []).join(', '),
    'Dates: ' + choices,
    'Lucky Draw ticket: ' + (ticketGranted ? record.ticketCode + ' (reserved)' : 'none'),
    '',
    'Open the sheet to confirm it. It is only confirmed when we reply on WhatsApp.'
  ];
  MailApp.sendEmail(to, 'New CNY booking request ' + record.reference, lines.join('\n'));
}
