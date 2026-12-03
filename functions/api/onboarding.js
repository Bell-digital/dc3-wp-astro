// Cloudflare Pages Function: replaces the WordPress REST route /wp-json/dc3/v1/onboarding
// used by the device onboarding app in public/onboarding/. Emails each entry via Resend.
//
// Environment variables (same Resend setup as functions/api/contact.js):
//   RESEND_API_KEY   secret
//   CONTACT_FROM     e.g. "DC3 Website <website@dc3control.com>"
//   ONBOARDING_TO    optional, comma-separated; defaults to support@dc3control.com,
//                    the address the onboarding app itself names as the recipient.
//
// The app expects { success: true } on success and { error } otherwise.

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestPost({ request, env }) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ success: false, error: 'Bad request' }, 400);
  }

  // Honeypot field sent by the app ("website" must stay empty).
  if (data.website) return json({ success: true });

  const required = ['submittedBy', 'date', 'systemType', 'customerName', 'serialNumber'];
  for (const k of required) {
    if (!String(data[k] || '').trim()) return json({ success: false, error: 'Please fill in all required fields.' }, 400);
  }

  const to = (env.ONBOARDING_TO || 'support@dc3control.com').split(',').map((s) => s.trim()).filter(Boolean);
  if (!env.RESEND_API_KEY || !env.CONTACT_FROM) {
    return json({ success: false, error: 'Submission email is not configured yet. Please contact DC3 support.' }, 500);
  }

  const subject = String(data._subject || `IoT Device Onboarding Form Submission - ${data.systemType}`).slice(0, 200);
  const body = String(data._body || '').slice(0, 20000);
  const replyTo = /@/.test(String(data.submitterEmail || '')) ? String(data.submitterEmail).trim() : undefined;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.CONTACT_FROM,
      to,
      reply_to: replyTo,
      subject,
      text: body,
      html: `<pre style="font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap">${esc(body)}</pre>`,
    }),
  });
  if (!res.ok) return json({ success: false, error: 'Failed to send submission. Please try again.' }, 502);
  return json({ success: true });
}

export const onRequest = () => json({ success: false, error: 'Method not allowed' }, 405);
