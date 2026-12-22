#!/usr/bin/env python3
"""
Venu.Finds link check
=====================
Opens every product link in data.js and saves what it finds to link-report.js.
admin.html reads that file and lists links that don't open in its notifications.

Run it:  double-click check-links-windows.bat (Windows) or check-links-mac.command (Mac),
         or type  python3 tools/check_links.py  in a terminal.

Needs Python 3.8 or newer and nothing else (only Python's own modules).

What it reports for each product:
  ok       the link opens a page
  broken   the link doesn't open: page not found, site gone, endless redirects,
           or it lands on the store's home page or an error page instead of the product
  warn     it opens, but an Amazon page without your affiliate tag (it won't earn)
  unknown  the store blocked the check or didn't answer; open the link yourself to see

It visits each link once per run, one request at a time per website. Before it opens a store's
own product page it removes your affiliate tag from the address, to keep checks out of your
affiliate click counts as far as possible.
"""

import argparse
import contextlib
import datetime
import http.client
import http.cookiejar
import json
import os
import re
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

TIMEOUT = 20          # seconds to wait for a website
MAX_HOPS = 10         # redirects to follow before calling it a loop
HOST_GAP = 1.0        # seconds between two requests to the same website
WORKERS = 4           # links checked at the same time (on different websites)
MAX_BODY = 400_000    # bytes of a page to read (enough to spot a robot check)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-IN,en;q=0.9",
}

AMAZON = re.compile(r"(^|\.)amazon\.(in|com|co\.uk|de|fr|it|es|nl|se|pl|ca|ae|sa|sg|eg|com\.au|com\.br|com\.mx|com\.tr|co\.jp)$", re.I)
STORE_DOMAINS = ("flipkart.com", "meesho.com", "myntra.com", "ajio.com", "nykaa.com", "nykaafashion.com")
# Affiliate hand-off pages on store domains: these must be opened exactly as they are
HANDOFF_PATHS = ("/af_invite/", "/s/", "/dl/")
# Tracking and affiliate parameters removed before opening a store's own product page
TRACKING = {"tag", "linkcode", "linkid", "ascsubtag", "btn_type", "btn_ref", "creative", "creativeasin", "camp",
            "ref_", "affid", "affextparam1", "affextparam2", "fbclid", "gclid"}
AMAZON_PRODUCT = re.compile(r"/(dp|gp/product|gp/aw/d)/", re.I)
AMAZON_BOT = (b"validatecaptcha", b"api-services-support@amazon.com", b"type the characters you see")
ERROR_PATH = re.compile(r"/(errors?|404|page-?not-?found|pagenotfound|notfound)(/|\.|$)", re.I)
RETRY_KINDS = {"timeout", "network", "busy"}
NETWORK_KINDS = {"dns", "timeout", "network", "refused", "ssl"}


def host_of(url):
    try:
        return (urllib.parse.urlsplit(url).hostname or "").lower()
    except ValueError:
        return ""


def short_host(host):
    return host[4:] if host.startswith("www.") else host


def is_amazon(host):
    return bool(AMAZON.search(host))


def is_store(host):
    return is_amazon(host) or any(host == d or host.endswith("." + d) for d in STORE_DOMAINS)


def as_request_url(url):
    """Encode spaces and other characters the way a browser does before sending."""
    return urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~")


def strip_tracking(url):
    """Remove affiliate and tracking parameters from a store's own product page address."""
    parts = urllib.parse.urlsplit(url)
    host = (parts.hostname or "").lower()
    if not is_store(host) or host.startswith(("dl.", "affiliate.")) or any(p in parts.path for p in HANDOFF_PATHS):
        return url
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
             if k.lower() not in TRACKING and not k.lower().startswith("utm_")]
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))


def has_amazon_tag(urls):
    for u in urls:
        parts = urllib.parse.urlsplit(u)
        if is_amazon((parts.hostname or "").lower()):
            if any(k.lower() == "tag" and v.strip() for k, v in urllib.parse.parse_qsl(parts.query)):
                return True
    return False


def reached_amazon_product(urls):
    return any(is_amazon(host_of(u)) and AMAZON_PRODUCT.search(urllib.parse.urlsplit(u).path) for u in urls)


# ---------- One request at a time per website ----------
_locks, _last, _guard = {}, {}, threading.Lock()


@contextlib.contextmanager
def polite(host):
    with _guard:
        lock = _locks.setdefault(host, threading.Lock())
    with lock:
        wait = _last.get(host, 0) + HOST_GAP - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        try:
            yield
        finally:
            _last[host] = time.monotonic()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hand every redirect back, so each step can be looked at."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(opener, url):
    req = urllib.request.Request(as_request_url(url), headers=HEADERS)
    with polite(host_of(url)):
        try:
            with opener.open(req, timeout=TIMEOUT) as resp:
                return resp.status, None, resp.read(MAX_BODY)
        except urllib.error.HTTPError as e:
            location = e.headers.get("Location") if e.headers else None
            e.close()
            return e.code, location, b""


def result(status, kind, reason="", code=None):
    return {"status": status, "kind": kind, "reason": reason, "code": code}


def describe_error(err, host):
    """Turn a network error into (kind, reason)."""
    name = short_host(host) or "The website"
    reason = getattr(err, "reason", err)
    if isinstance(reason, socket.gaierror):
        return "dns", name + " can't be found. The web address may be wrong, or the site is gone."
    if isinstance(reason, ssl.SSLCertVerificationError) or isinstance(err, ssl.SSLCertVerificationError):
        return "ssl", "Couldn't verify " + name + "'s security certificate, so it couldn't be checked."
    if isinstance(reason, (socket.timeout, TimeoutError)) or isinstance(err, (socket.timeout, TimeoutError)):
        return "timeout", name + " didn't answer within " + str(TIMEOUT) + " seconds, so it couldn't be checked."
    if isinstance(reason, ConnectionRefusedError):
        return "refused", name + " refused the connection, so it couldn't be checked."
    if isinstance(reason, ssl.SSLError) or isinstance(err, ssl.SSLError):
        return "ssl", "A secure connection to " + name + " failed, so it couldn't be checked."
    if isinstance(err, (http.client.InvalidURL, ValueError)):
        return "invalid", "This isn't a valid web address."
    return "network", "Couldn't connect to " + name + ", so it couldn't be checked."


def check_link(raw):
    url = raw.strip()
    if not re.match(r"^https?://[^/\s]+", url, re.I):
        return result("broken", "invalid", "This isn't a web address. It should start with https://")
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    chain = [url]                       # every address on the way, as the links gave them
    current = url
    start_path = urllib.parse.urlsplit(url).path
    target = url
    code = None
    body = b""
    for _ in range(MAX_HOPS + 1):
        target = strip_tracking(current)
        host = host_of(target)
        try:
            code, location, body = fetch(opener, target)
        except Exception as err:  # network trouble of any kind
            kind, reason = describe_error(err, host)
            status = "broken" if kind in ("dns", "invalid") else "unknown"
            return result(status, kind, reason)
        if code in (301, 302, 303, 307, 308):
            if not location:
                return result("unknown", "redirect", short_host(host) + " sent a redirect without an address, so it couldn't be checked.", code)
            nxt = urllib.parse.urljoin(target, location.strip())
            scheme = urllib.parse.urlsplit(nxt).scheme.lower()
            if scheme not in ("http", "https"):
                return result("unknown", "app", "It hands off to an app (" + scheme + "://), so it couldn't be checked in a browser.", code)
            current = nxt
            chain.append(current)
            continue
        break
    else:
        return result("broken", "loop", "The link keeps redirecting and never reaches a page.", code)

    host = host_of(target)
    name = short_host(host)
    path = urllib.parse.urlsplit(target).path
    if 200 <= code < 300:
        low = body.lower()
        if is_amazon(host) and any(m in low for m in AMAZON_BOT):
            r = result("unknown", "blocked", "Amazon showed a robot check, so the page couldn't be checked.", code)
        elif start_path.strip("/") and not path.strip("/"):
            return result("broken", "home", "It opens the " + name + " home page instead of the product. The product may have been removed.", code)
        elif ERROR_PATH.search(path):
            return result("broken", "error-page", "It ends on an error page at " + name + ".", code)
        else:
            r = result("ok", "ok", "", code)
    elif code == 404:
        return result("broken", "not-found", name + " says this page doesn't exist (404).", code)
    elif code == 410:
        return result("broken", "gone", name + " says this page was removed (410).", code)
    elif code == 400:
        return result("broken", "bad-request", name + " couldn't open this link (400).", code)
    elif code == 429 or code >= 500:
        r = result("unknown", "busy", name + " was busy or blocked the check (" + str(code) + "), so it couldn't be checked.", code)
    else:
        r = result("unknown", "blocked", name + " blocked the check (" + str(code) + "), so it couldn't be checked.", code)

    if reached_amazon_product(chain) and not has_amazon_tag(chain):
        return result("warn", "tag", "The Amazon page it opens has no affiliate tag, so you won't earn from it.", code)
    return r


def check_with_retry(url):
    r = check_link(url)
    if r["status"] == "unknown" and r["kind"] in RETRY_KINDS:
        time.sleep(3)
        r = check_link(url)
    return r


def load_products(data_file):
    text = data_file.read_text(encoding="utf-8")
    start = text.index("{", text.index("VENU_DATA"))
    data = json.loads(text[start:text.rindex("}") + 1])
    return [p for p in data.get("products", []) if isinstance(p, dict) and p.get("id")]


def write_report(report_file, results):
    now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0)
    report = {"version": 1, "checkedAt": now.isoformat().replace("+00:00", "Z"), "results": results}
    text = ("/* Venu.Finds link check results from " + now.strftime("%d %b %Y") +
            ". Written by tools/check_links.py; read by admin.html. */\n"
            "window.VENU_LINK_REPORT = " + json.dumps(report, indent=1, ensure_ascii=True) + ";\n")
    tmp = report_file.with_name(report_file.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, report_file)


def main(argv=None):
    global TIMEOUT
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description="Check that every product link opens.")
    ap.add_argument("--site", default=str(Path(__file__).resolve().parent.parent), help="the site folder with data.js")
    ap.add_argument("--timeout", type=int, default=TIMEOUT, help="seconds to wait for a website")
    args = ap.parse_args(argv)
    TIMEOUT = args.timeout

    site = Path(args.site)
    data_file, report_file = site / "data.js", site / "link-report.js"
    if not data_file.exists():
        print("Couldn't find data.js in " + str(site) + ". Keep this tools folder inside your site folder.")
        return 2
    products = [p for p in load_products(data_file) if str(p.get("url", "")).strip()]
    print("Venu.Finds link check: " + str(len(products)) + " product links\n")
    started = time.monotonic()
    results, done = {}, 0
    labels = {"ok": "ok     ", "broken": "BROKEN ", "warn": "CHECK  ", "unknown": "SKIPPED"}
    try:
        with ThreadPoolExecutor(max_workers=WORKERS) as pool:
            jobs = {pool.submit(check_with_retry, str(p["url"])): p for p in products}
            for job in as_completed(jobs):
                p = jobs[job]
                r = job.result()
                r["url"] = str(p["url"]).strip()
                results[str(p["id"])] = r
                done += 1
                line = "[" + str(done).rjust(len(str(len(products)))) + "/" + str(len(products)) + "] " + labels[r["status"]] + " " + str(p.get("name") or p["id"])
                print(line + ("  -  " + r["reason"] if r["reason"] else ""), flush=True)
    except KeyboardInterrupt:
        print("\nStopped. Nothing was saved.")
        return 1

    count = {s: sum(1 for r in results.values() if r["status"] == s) for s in ("ok", "broken", "warn", "unknown")}
    if results and not count["ok"] and not count["warn"] and all(r["kind"] in NETWORK_KINDS for r in results.values()):
        print("\nNo website could be reached. Check your internet connection and run the check again. Nothing was saved.")
        if any(r["kind"] == "ssl" for r in results.values()):
            print("On a Mac, open your Python folder in Applications and double-click 'Install Certificates.command' first.")
        return 2

    write_report(report_file, results)
    secs = int(time.monotonic() - started)
    print("\nDone in " + (str(secs // 60) + " min " if secs >= 60 else "") + str(secs % 60) + " s: " +
          str(count["ok"] + count["warn"]) + " open, " + str(count["broken"]) + " don't open, " +
          str(count["unknown"]) + " couldn't be checked" + (", " + str(count["warn"]) + " without an affiliate tag" if count["warn"] else "") + ".")
    if any(r["kind"] == "ssl" for r in results.values()):
        print("Some secure connections failed. On a Mac, double-click 'Install Certificates.command' in your Python folder, then run this again.")
    print("Saved to link-report.js. Refresh admin.html to see the results in your notifications.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
