import glob
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

errors = []

html_files = sorted(glob.glob("*.html"))
if not html_files:
    errors.append("No HTML files found at repo root.")

secret_patterns = [
    r"sb_secret_[A-Za-z0-9_]+",
    r"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_\-]{20,}",
    r"SINRICPRO_APP_SECRET\s*=\s*['\"](?!YOUR_)[^'\"]+['\"]",
]

for f in html_files:
    txt = open(f, encoding="utf-8", errors="replace").read()
    if "<title>" not in txt.lower():
        errors.append(f"{f}: missing <title>")
    if 'name="viewport"' not in txt.lower():
        errors.append(f"{f}: missing viewport meta tag")

    # Local refs check
    for m in re.finditer(r'(?:src|href)=["\']([^"\']+)["\']', txt):
        url = m.group(1)
        if url.startswith(("http://", "https://", "//", "#", "mailto:", "tel:", "data:", "javascript:")):
            continue
        clean = url.split("?")[0].split("#")[0].lstrip("/")
        if clean and not os.path.exists(clean):
            errors.append(f"{f}: broken local reference '{url}'")

    # CSP: disallow inline executable scripts and inline on* handlers
    for attrs, body in re.findall(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", txt, re.S | re.I):
        if body.strip() and "application/json" not in attrs and "application/ld+json" not in attrs:
            errors.append(f"{f}: inline executable <script> violates CSP script-src 'self'")
    if re.search(r"\bon[a-z]+\s*=", txt, re.I):
        errors.append(f"{f}: inline event handler violates CSP")

# Scan source code for accidental hardcoded secrets
for path in glob.glob("js/*.js") + ["main.js"]:
    if not os.path.exists(path):
        continue
    txt = open(path, encoding="utf-8", errors="replace").read()
    if re.search(r"service_role|SERVICE_ROLE", txt):
        errors.append(f"{path}: frontend code must never reference service_role keys")

for path in glob.glob("js/*.js") + glob.glob("api/**/*.js", recursive=True) + ["main.js", "firmware/autopas24_controller_v1/config.example.h"]:
    if not os.path.exists(path):
        continue
    txt = open(path, encoding="utf-8", errors="replace").read()
    for pat in secret_patterns:
        if re.search(pat, txt):
            errors.append(f"{path}: matched secret pattern '{pat}'")

# Validate vercel.json and headers
vj = json.load(open("vercel.json", encoding="utf-8"))
all_headers = {h["key"].lower(): h["value"] for rule in vj.get("headers", []) if rule.get("source") == "/(.*)" for h in rule.get("headers", [])}
for required in ["content-security-policy", "x-content-type-options", "x-frame-options", "strict-transport-security", "referrer-policy", "permissions-policy"]:
    if required not in all_headers:
        errors.append(f"vercel.json: missing security header '{required}'")

# Validate .vercelignore keeps supabase vendor lib and api/ deployed
vi = open(".vercelignore", encoding="utf-8").read().splitlines()
for bad in ["supabase", "supabase/", "api", "api/", "assets", "assets/"]:
    if bad in [l.strip() for l in vi]:
        errors.append(f".vercelignore: '{bad}' would block required files from deploying")

# Validate sitemap.xml
ET.parse("sitemap.xml")

if errors:
    print("VERIFICATION FAILED:")
    for e in errors:
        print("  -", e)
    sys.exit(1)

print(f"PASS: Verified {len(html_files)} HTML pages, CSP rules, secret scan, vercel.json, .vercelignore, and sitemap.xml.")
