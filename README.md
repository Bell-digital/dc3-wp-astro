# DC3 Control website (static Astro copy of the WordPress site)

Stop-gap replacement for the WordPress site at https://dc3control.com while the
redesign is in approval. Every page, its text, URLs, images and look are a
snapshot of the live WordPress site taken on 2026-12-03. Nothing was reworded.

## How it works
- `src/wp/<slug>/` holds each page's cleaned `head.html`, `body.html` and the
  original `<html>`/`<body>` attributes. `src/pages/**/index.astro` renders them
  through `src/layouts/WpPage.astro`. `src/pages/404.astro` is the WP 404 page.
- `public/wp-content`, `public/wp-includes`: theme CSS/JS (Avada), images, PDFs,
  at the same paths WordPress used, so image URLs indexed by Google still work.
- `public/_redirects`: the 301s the WordPress site already had, plus `/feed/`.
- Forms: the Gravity Forms markup is kept as-is. `public/js/dc3-forms.js` validates
  and posts to `functions/api/contact.js` (Cloudflare Pages Function), which emails
  the submission with Resend. The confirmation element keeps Gravity Forms' id, so
  the LinkedIn conversion tag on the Contact form still fires.
- Removed WordPress-only parts: REST/oEmbed/RSD links, emoji script, Gravity Forms
  and reCAPTCHA scripts, admin-ajax call. Kept: GA4 (G-XXVNC52C9Q), LinkedIn Insight,
  VBOUT tracking, CookieYes banner, Google Maps embeds.

## Editing text
Find the page under `src/wp/<slug>/body.html` and edit the HTML directly.
Header/footer are repeated in each page (as WordPress rendered them), so a
footer change is a find-and-replace across `src/wp/`.

## Form email settings (Cloudflare Pages > Settings > Variables and Secrets)
| Name | Value |
| --- | --- |
| `RESEND_API_KEY` (secret) | Resend key for a verified sending domain |
| `CONTACT_FROM` | e.g. `DC3 Website <website@dc3control.com>` |
| `CONTACT_TO` | default recipients, comma-separated |
| `CONTACT_TO_1`, `_2`, `_3`, `_4`, `_8` | optional per-form recipients (1 Warranty, 2 Toolkit, 3 Contact/Get Started, 4 ROI, 8 Midland Open House) |
| `TURNSTILE_SECRET` (secret, optional) | turns on Turnstile; also set `TURNSTILE_SITE_KEY` in `public/js/dc3-forms.js` |

## Commands
- `npm run build` builds to `dist/`
- `npm run preview` serves `dist/` with the form function and redirects (wrangler)
- `python3 scripts/convert.py <mirror>/dc3control.com` regenerates pages from a new wget mirror
- `python3 scripts/missing-assets.py` lists referenced files missing from `public/`
