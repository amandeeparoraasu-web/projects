// aud-mailer: emails AUD evaluation sheets to fixed, verified recipients only.
const TO = ["amandeeparoraasu@gmail.com", "monica.bhatia7@gmail.com"];
const FROM = { email: "reports@notify.amandeeparora.com", name: "AUD Mock Exam (CL)" };
const ORIGINS = ["https://aud-cl.amandeeparora.com", "https://aud-exam-cl.amandeeparoraasu.workers.dev"];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return new Response("AUD report mailer is running.", { headers: cors });
    if (!ORIGINS.includes(origin)) return new Response("Forbidden", { status: 403, headers: cors });
    const raw = await request.text();
    if (raw.length > 1500000) return new Response("Too large", { status: 413, headers: cors });
    let d;
    try { d = JSON.parse(raw); } catch (e) { return new Response("Bad JSON", { status: 400, headers: cors }); }
    const subject = String(d.subject || "AUD evaluation").slice(0, 180);
    const html = String(d.html || "").slice(0, 1400000);
    const text = String(d.text || "").slice(0, 20000);
    const results = [];
    for (const to of TO) {
      try {
        await env.EMAIL.send({ to, from: FROM, subject, html, text });
        results.push({ to, ok: true });
      } catch (e) {
        results.push({ to, ok: false, error: String((e && e.code) || "") + " " + String((e && e.message) || e) });
      }
    }
    const ok = results.some(r => r.ok);
    return new Response(JSON.stringify({ ok, results }), {
      status: ok ? 200 : 502,
      headers: Object.assign({}, cors, { "Content-Type": "application/json" })
    });
  }
};
