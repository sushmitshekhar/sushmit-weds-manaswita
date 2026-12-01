# Visitor Tracking & Invite Link Guide

## 1. Creating Personalized Invite Links
Open **`https://<your-domain>/invite-links.html`** (this page is hidden from navigation and marked `noindex`).

- Enter a guest or family name (e.g., `Rohan Verma & Family`) and channel (`WhatsApp`, `SMS`, `Email`).
- Copy the generated link (e.g., `https://<your-domain>/?guest=Rohan+Verma+%26+Family&via=whatsapp`) or click **Send via WhatsApp**.
- When the guest opens their link:
  - Their `guestTag` and `via` channel are logged on every page view and interaction.
  - Their name is automatically pre-filled in the RSVP form.
- You can also use **Bulk Link Generator** to paste a list of names (one per line) and generate all links at once.

---

## 2. Viewing Visitor Logs in Vercel (Works Immediately)
Every visit, envelope open, section view, map click, `.ics` download, and RSVP submission is automatically logged by `/api/track` (`api/track.js`).

1. Open your project in **Vercel Dashboard**.
2. Go to **Logs** (Runtime Logs).
3. Filter by `[VISITOR_TRACK]` to inspect every visitor's:
   - Timestamp, Event Type, Session ID, `guestTag`, `via`
   - IP address, City, Region, Country, Coordinates (from Vercel headers)
   - Device/User-Agent, Screen & Viewport size, Language, Timezone, Connection, Referrer
   - Full RSVP payload backup (`eventType: "rsvp_submitted"`)

---

## 3. Saving All Visitor Logs to Google Sheets (2-Minute Setup)
To persist every visitor event into a Google Sheet automatically:

1. Create a new **Google Sheet** and open **Extensions → Apps Script**.
2. Paste this script and click **Save**:

```javascript
function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      "Timestamp", "Event", "Session ID", "Guest Tag", "Via",
      "IP", "City", "Region", "Country", "Latitude", "Longitude",
      "Language", "Timezone", "Screen", "Viewport", "Connection",
      "Referrer", "Page URL", "User Agent", "Details (JSON)"
    ]);
  }

  var data = JSON.parse(e.postData.contents || "{}");
  sheet.appendRow([
    data.timestamp || new Date().toISOString(),
    data.eventType || "",
    data.sessionId || "",
    data.guestTag || "",
    data.via || "",
    data.ip || "",
    data.city || "",
    data.region || "",
    data.country || "",
    data.latitude || "",
    data.longitude || "",
    data.language || "",
    data.timezone || "",
    data.screen || "",
    data.viewport || "",
    data.connection || "",
    data.referrer || "",
    data.pageUrl || "",
    data.userAgent || "",
    data.details ? JSON.stringify(data.details) : ""
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

3. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
   - Copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
4. In **Vercel Dashboard → Project Settings → Environment Variables**, add:
   - **Name**: `TRACKING_WEBHOOK_URL`
   - **Value**: *(paste your Web app URL)*
5. Redeploy once in Vercel (or push any commit) so the new environment variable takes effect.
