/**
 * Vercel Serverless Function: /api/track
 * Captures visitor metadata (IP, approximate geo from Vercel headers, device/browser,
 * referrer, ?guest= invite tag, and interaction/RSVP backup events) and forwards
 * to a Google Apps Script webhook (TRACKING_WEBHOOK_URL) if configured.
 */

function decodeHeader(val) {
  if (!val || typeof val !== "string") return "";
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  let body = {};
  try {
    if (typeof req.body === "string") {
      body = req.body ? JSON.parse(req.body) : {};
    } else if (req.body && typeof req.body === "object") {
      body = req.body;
    }
  } catch {
    body = {};
  }

  const forwardedFor = req.headers["x-forwarded-for"];
  const ip =
    (typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "") ||
    req.headers["x-real-ip"] ||
    "";

  const record = {
    timestamp: new Date().toISOString(),
    eventType: String(body.eventType || "page_view").slice(0, 64),
    sessionId: String(body.sessionId || "").slice(0, 64),
    guestTag: String(body.guestTag || "").slice(0, 120),
    via: String(body.via || "").slice(0, 64),
    ip,
    city: decodeHeader(req.headers["x-vercel-ip-city"]),
    region: decodeHeader(req.headers["x-vercel-ip-country-region"]),
    country: decodeHeader(req.headers["x-vercel-ip-country"]),
    latitude: req.headers["x-vercel-ip-latitude"] || "",
    longitude: req.headers["x-vercel-ip-longitude"] || "",
    userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
    referrer: String(body.referrer || req.headers["referer"] || "").slice(0, 300),
    pageUrl: String(body.pageUrl || "").slice(0, 400),
    screen: String(body.screen || "").slice(0, 32),
    viewport: String(body.viewport || "").slice(0, 32),
    language: String(body.language || "").slice(0, 32),
    timezone: String(body.timezone || "").slice(0, 64),
    connection: String(body.connection || "").slice(0, 32),
    details: body.details && typeof body.details === "object" ? body.details : undefined,
  };

  // Always log structured JSON to Vercel Runtime Logs
  console.log("[VISITOR_TRACK]", JSON.stringify(record));

  // Forward to Google Apps Script / Webhook if configured in Vercel Env Vars
  const webhookUrl = process.env.TRACKING_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(4000),
      });
    } catch (err) {
      console.error("[VISITOR_TRACK_WEBHOOK_ERROR]", err?.message || err);
    }
  }

  res.status(200).json({ ok: true });
};
