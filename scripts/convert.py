#!/usr/bin/env python3
"""One-time converter: WordPress HTML snapshot -> Astro page sources.

Usage: python3 scripts/convert.py <mirror-root>/dc3control.com

Reads every */index.html in the wget mirror, strips WordPress-only pieces
(REST/oEmbed links, emoji, Gravity Forms + reCAPTCHA scripts, admin-ajax
calls), rewrites asset and page links to root-relative paths, and writes:
  src/wp/<slug>/head.html, body.html, attrs.json
  src/pages/<path>/index.astro
Assets (wp-content, wp-includes) are copied into public/ with ?ver= query
strings removed from file names.
"""
import json, os, re, shutil, sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
HOSTRE = r'(?:https?:)?//(?:www\.)?dc3control\.com'


class AttrGrab(HTMLParser):
    def __init__(self):
        super().__init__()
        self.attrs = None

    def handle_starttag(self, tag, attrs):
        if self.attrs is None:
            d = {}
            for k, v in attrs:
                d.setdefault(k, '' if v is None else v)
            self.attrs = d


def tag_attrs(tag_html):
    p = AttrGrab()
    p.feed(tag_html)
    return p.attrs or {}


def strip_ver(url):
    return re.sub(r'\?[^"\'\s)]*$', '', url)


# ---------- head / body cleanup ----------
DROP_HEAD = [
    r'<link[^>]+rel=["\']https://api\.w\.org/["\'][^>]*>',
    r'<link[^>]+application/json\+oembed[^>]*>',
    r'<link[^>]+text/xml\+oembed[^>]*>',
    r'<link[^>]+title="JSON"[^>]*>',
    r'<link[^>]+rel=["\']EditURI["\'][^>]*>',
    r'<link[^>]+rel=["\']shortlink["\'][^>]*>',
    r'<link[^>]+application/rss\+xml[^>]*>',
    r'<link[^>]+rel=["\']dns-prefetch["\'][^>]*google\.com[^>]*>',
    r'<meta name="generator"[^>]*>',
    r'<style id="wp-emoji-styles-inline-css">.*?</style>',
]

# scripts removed when their src or id/content matches
DROP_SCRIPT_SRC = [
    'recaptcha/api.js', 'gravityformsrecaptcha/', 'plugins/gravityforms/',
    'wp-includes/js/dist/',
]
DROP_SCRIPT_INLINE = [
    'gforms_recaptcha', 'gform', 'wp-emoji', 'wp-i18n', 'fusion_login_nonce',
    '"prefetch":[', 'speculationrules',
]


def clean_scripts(html):
    def repl(m):
        attrs, body = m.group(1), m.group(2)
        src = re.search(r'src=["\']([^"\']+)', attrs)
        if src:
            return '' if any(s in src.group(1) for s in DROP_SCRIPT_SRC) else m.group(0)
        if 'application/ld+json' in attrs:
            return m.group(0)
        probe = attrs + body[:4000]
        if any(s in probe for s in DROP_SCRIPT_INLINE):
            return ''
        return m.group(0)
    return re.sub(r'<script\b([^>]*)>(.*?)</script>', repl, html, flags=re.S)


def rewrite_urls(html):
    # escaped JSON urls inside inline scripts: https:\/\/dc3control.com\/wp-content
    html = re.sub(r'https?:\\/\\/(?:www\.)?dc3control\.com\\/(wp-content|wp-includes)', r'\\/\1', html)

    def attr(m):
        name, q, val = m.group(1), m.group(2), m.group(3)
        if name in ('content',):
            return m.group(0)
        new = re.sub(HOSTRE + r'(/(?:wp-content|wp-includes)/[^\s,"\'?]*)(\?[^\s,"\']*)?', r'\1', val)
        new = re.sub(HOSTRE + r'(/[^"\']*)?$', lambda x: x.group(1) or '/', new) if name == 'href' else new
        return f'{name}={q}{new}{q}'
    html = re.sub(r'\b([a-zA-Z_:][-a-zA-Z0-9_:.]*)=(["\'])(.*?)\2', attr, html, flags=re.S)
    # css url(...) in inline styles/style blocks
    html = re.sub(r'url\(\s*(["\']?)' + HOSTRE + r'(/(?:wp-content|wp-includes)/[^"\')?]*)(\?[^"\')]*)?\1\s*\)',
                  r'url(\1\2\1)', html)
    return html


def keep_canonical_absolute(head):
    # attr rewriting turned canonical href into "/x/"; restore absolute form
    return re.sub(r'(<link rel="canonical" href=")(/[^"]*)"', r'\1https://dc3control.com\2"', head)


def convert_forms(body):
    # Gravity Forms -> same markup, handled by /js/dc3-forms.js posting to /api/contact
    body = re.sub(r"<div class='gf_invisible ginput_recaptchav3'.*?</div>", '', body, flags=re.S)
    body = re.sub(r"(<form method='post' enctype='multipart/form-data'\s+id='gform_(\d+)'\s+action=')[^']*'",
                  r"\1/api/contact' data-dc3-form='\2'", body)
    return body


def main():
    pages = []
    for dirpath, _, files in os.walk(SRC):
        if 'index.html' in files and '/wp-' not in dirpath and not dirpath.endswith('/onboarding'):  # onboarding is a standalone app (public/onboarding/)
            rel = os.path.relpath(dirpath, SRC)
            pages.append('' if rel == '.' else rel)
    pages.sort()
    for rel in pages:
        h = open(os.path.join(SRC, rel, 'index.html'), encoding='utf-8').read()
        html_tag = re.search(r'<html[^>]*>', h).group(0)
        body_tag = re.search(r'<body[^>]*>', h).group(0)
        head = h[h.find('<head>') + 6:h.find('</head>')]
        body = h[h.find(body_tag) + len(body_tag):h.rfind('</body>')]
        for pat in DROP_HEAD:
            head = re.sub(pat, '', head, flags=re.S)
        head = keep_canonical_absolute(rewrite_urls(clean_scripts(head)))
        body = convert_forms(rewrite_urls(clean_scripts(body)))
        has_form = "data-dc3-form=" in body
        if has_form:
            body += '\n<script src="/js/dc3-forms.js" defer></script>\n'
        slug = rel.replace('/', '__') or 'home'
        out = os.path.join(ROOT, 'src', 'wp', slug)
        os.makedirs(out, exist_ok=True)
        open(os.path.join(out, 'head.html'), 'w').write(head.strip() + '\n')
        open(os.path.join(out, 'body.html'), 'w').write(body.strip() + '\n')
        json.dump({'html': tag_attrs(html_tag), 'body': tag_attrs(body_tag)},
                  open(os.path.join(out, 'attrs.json'), 'w'), indent=1)
        if rel == '404':  # WordPress "Page Not Found" page -> Astro 404 route
            pdir, pfile, depth = os.path.join(ROOT, 'src', 'pages'), '404.astro', '../'
        else:
            pdir, pfile = os.path.join(ROOT, 'src', 'pages', rel), 'index.astro'
            depth = '../' * (len(rel.split('/')) + 1 if rel else 1)
        os.makedirs(pdir, exist_ok=True)
        if rel == '':  # homepage is hand-built (src/components/Home.astro); keep it
            print('page / (kept hand-built index.astro)')
            continue
        open(os.path.join(pdir, pfile), 'w').write(
            "---\n"
            f"import WpPage from '{depth}layouts/WpPage.astro';\n"
            f"import head from '{depth}wp/{slug}/head.html?raw';\n"
            f"import body from '{depth}wp/{slug}/body.html?raw';\n"
            f"import attrs from '{depth}wp/{slug}/attrs.json';\n"
            "---\n"
            "<WpPage attrs={attrs} head={head} body={body} />\n")
        print('page', '/' + rel + ('/' if rel else ''), 'form' if has_form else '')

    # assets
    for top in ('wp-content', 'wp-includes'):
        for dirpath, _, files in os.walk(os.path.join(SRC, top)):
            for f in files:
                srcf = os.path.join(dirpath, f)
                relf = os.path.relpath(srcf, SRC)
                dst = os.path.join(ROOT, 'public', strip_ver(relf))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                if f.endswith('.css') or '.css?' in f:
                    css = open(srcf, encoding='utf-8', errors='replace').read()
                    css = re.sub(r'url\(\s*(["\']?)' + HOSTRE + r'(/[^"\')?]*)(\?[^"\')]*)?\1\s*\)', r'url(\1\2\1)', css)
                    css = re.sub(r'url\(\s*(["\']?)([^"\')]+?\.(?:woff2?|ttf|eot|svg|otf))\?[^"\')]*\1\s*\)', r'url(\1\2\1)', css)
                    open(dst, 'w').write(css)
                else:
                    shutil.copyfile(srcf, dst)


if __name__ == '__main__':
    main()
