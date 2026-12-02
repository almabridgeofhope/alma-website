#!/usr/bin/env python3
"""Erzeugt die Web-Ansicht eines Mailings: ohne Browser-Link, ohne Abmelde-Zeilen, noindex.

Aufruf: python3 scripts/mailing-webansicht.py mailings/2026-12-weihnachtsessen.html public/newsletter/weihnachten-2026.html
"""
import re
import sys

NOINDEX = '<meta name="robots" content="noindex">\n'


def webansicht(html: str) -> str:
    html = re.sub(r"<!--WEBLINK-->.*?<!--/WEBLINK-->\n\n", "", html, flags=re.S)
    html = re.sub(r"      Du erhältst diese E-Mail.*?Abmelden</a>\n", "", html, flags=re.S)
    html = html.replace("<title>", NOINDEX + "<title>", 1)
    return html


if __name__ == "__main__":
    quelle, ziel = sys.argv[1], sys.argv[2]
    with open(quelle, encoding="utf-8") as f:
        text = f.read()
    with open(ziel, "w", encoding="utf-8") as f:
        f.write(webansicht(text))
