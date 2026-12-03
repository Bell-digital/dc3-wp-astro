#!/usr/bin/env python3
"""List /wp-content and /wp-includes files referenced by the built site but missing from public/."""
import os, re, sys, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pub = os.path.join(ROOT, 'public')
refs = set()
for base in (os.path.join(ROOT, 'dist'), pub):
    for dp, _, fs in os.walk(base):
        for f in fs:
            if not f.endswith(('.html', '.css', '.js')): continue
            p = os.path.join(dp, f)
            t = open(p, encoding='utf-8', errors='replace').read()
            for m in re.finditer(r'(?:https?:)?(?://(?:www\.)?dc3control\.com)?(?:\\?/)(wp-(?:content|includes)(?:\\?/[^\s"\'()<>,?\\#&]+)+)', t):
                refs.add(m.group(1).replace('\\/', '/'))
            if f.endswith('.css'):
                rel = os.path.relpath(dp, base)
                for m in re.finditer(r'url\(\s*["\']?(?!data:|https?:|/)([^"\')?#]+)', t):
                    refs.add(os.path.normpath(os.path.join(rel, m.group(1))))
for r in sorted(refs):
    r = urllib.parse.unquote(r)
    if not os.path.exists(os.path.join(pub, r)):
        print(r)
