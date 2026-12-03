// Cloudflare Pages Function: receives the site's form posts (replaces Gravity Forms)
// and emails them via Resend.
//
// Environment variables (Cloudflare Pages > Settings > Variables and Secrets):
//   RESEND_API_KEY    secret, Resend API key for a verified sending domain
//   CONTACT_FROM      e.g. "DC3 Website <website@dc3control.com>"
//   CONTACT_TO        comma-separated default recipients
//   CONTACT_TO_<ID>   optional per-form recipients, e.g. CONTACT_TO_1 for Warranty and Support
//   TURNSTILE_SECRET  optional; when set, a valid Turnstile token is required

const FORM_NAMES = {
  '1': 'Warranty and Support',
  '2': 'Toolkit',
  '3': 'Contact Us',
  '4': 'Calculate Your ROI',
  '8': 'Midland Open House RSVP',
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestPost({ request, env }) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ ok: false, error: 'Bad request' }, 400);
  }

  // Honeypot: pretend success for bots.
  if (data._hp) return json({ ok: true });

  const formId = String(data.formId || '');
  if (!FORM_NAMES[formId]) return json({ ok: false, error: 'Unknown form' }, 400);

  const fields = Array.isArray(data.fields) ? data.fields.slice(0, 40) : [];
  if (!fields.length) return json({ ok: false, error: 'Empty form' }, 400);

  if (env.TURNSTILE_SECRET) {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', data.turnstileToken || '');
    body.append('remoteip', request.headers.get('CF-Connecting-IP') || '');
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const v = await r.json().catch(() => ({}));
    if (!v.success) return json({ ok: false, error: 'Verification failed' }, 403);
  }

  const to = (env[`CONTACT_TO_${formId}`] || env.CONTACT_TO || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  if (!env.RESEND_API_KEY || !env.CONTACT_FROM || !to.length) {
    return json({ ok: false, error: 'Form email is not configured' }, 500);
  }

  const formName = FORM_NAMES[formId];
  const rows = fields
    .map((f) => `<tr><th align="left" style="padding:4px 12px 4px 0;vertical-align:top">${esc(f.label).slice(0, 200)}</th><td style="padding:4px 0;white-space:pre-wrap">${esc(f.value).slice(0, 5000)}</td></tr>`)
    .join('');
  const text = fields.map((f) => `${f.label}: ${f.value}`).join('\n');
  const emailField = fields.find((f) => /email/i.test(f.label) && /@/.test(f.value));
  const page = String(data.page || '').slice(0, 300);

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.CONTACT_FROM,
      to,
      reply_to: emailField ? emailField.value.trim() : undefined,
      subject: `New submission from "${formName}"`,
      html: `<p>New submission from <strong>${esc(formName)}</strong> on dc3control.com${esc(page)}</p><table>${rows}</table>`,
      text: `New submission from ${formName} (${page})\n\n${text}`,
    }),
  });
  if (!res.ok) return json({ ok: false, error: 'Email failed' }, 502);
  return json({ ok: true });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed' }, 405);
