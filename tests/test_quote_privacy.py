"""Browser regression tests for quote-draft privacy. Supabase is simulated; nothing leaves the machine.

    pip install playwright pytest && playwright install chromium
    python -m pytest tests -q
"""
import functools, json, threading, time, urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SUPABASE = "https://smvmpydidvtvxodbjcfg.supabase.co"
TOKEN_KEY = "sb-smvmpydidvtvxodbjcfg-auth-token"
PII = {"quoteName": "Zelda Privacytest", "quotePhone": "9876501234", "quoteEmail": "zelda@example.com",
       "quoteCity": "Secretville 560102", "quoteDetails": "Blue gate behind the temple"}
MARKERS = ["zelda", "privacytest", "9876501234", "secretville", "temple"]
DAY = 24 * 60 * 60 * 1000


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def base():
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://localhost:{server.server_port}/"
    server.shutdown()


@pytest.fixture(scope="session")
def playwright():
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(playwright):
    b = playwright.chromium.launch()
    yield b
    b.close()


@pytest.fixture(scope="session")
def no_js_browser(playwright):
    # A browser-level switch, so <noscript> renders as it does for a real visitor.
    b = playwright.chromium.launch(args=["--blink-settings=scriptEnabled=false"])
    yield b
    b.close()


class Site:
    def __init__(self, browser, base, **options):
        self.base, self.requests, self.inserts = base, [], []
        self.refresh_ok, self.logout_status, self.insert_status = True, 204, 201
        self.context = browser.new_context(**options)
        self.context.route("**/*", self.route)
        self.page = self.context.new_page()

    def route(self, route):
        req = route.request
        self.requests.append((req.method, req.url))
        if req.url.startswith(self.base):
            return route.continue_()
        if not req.url.startswith(SUPABASE):
            return route.abort()
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*",
                "access-control-allow-methods": "*"}
        reply = lambda status, body=None: route.fulfill(status=status, headers=cors,
                                                        content_type="application/json", body=json.dumps(body))
        if req.method == "OPTIONS":
            return reply(200)
        url = urllib.parse.urlparse(req.url)
        if url.path == "/auth/v1/token":
            if "refresh_token" in url.query:
                if not self.refresh_ok:
                    return reply(400, {"error": "invalid_grant", "error_description": "Invalid Refresh Token"})
                return reply(200, self.session("a@example.com"))
            return reply(200, self.session(req.post_data_json["email"]))
        if url.path == "/auth/v1/user":
            return reply(200, self.session("a@example.com")["user"])
        if url.path == "/auth/v1/logout":
            return reply(self.logout_status, {})
        if url.path == "/rest/v1/enquiries" and req.method == "POST":
            self.inserts.append(req.post_data_json)
            return reply(self.insert_status, {})
        if url.path == "/rest/v1/enquiries":
            return reply(200, [])
        return reply(200, {"full_name": "Test", "phone": ""})

    def session(self, email):
        uid = "00000000-0000-4000-8000-" + ("a" if email.startswith("a") else "b") * 12
        return {"access_token": "test-token", "token_type": "bearer", "refresh_token": "test-refresh",
                "expires_in": 3600, "expires_at": int(time.time()) + 3600,
                "user": {"id": uid, "email": email, "aud": "authenticated", "user_metadata": {}}}

    def go(self, path):
        self.page.goto(self.base + path)
        self.page.wait_for_load_state("networkidle")

    def login(self, email="a@example.com"):
        self.go("customer-login.html")
        self.page.fill("#email", email)
        self.page.fill("#password", "password123")
        with self.page.expect_navigation():
            self.page.click("button[type=submit]")
        self.page.wait_for_load_state("networkidle")

    def fill_quote(self):
        for field, value in PII.items():
            self.page.fill("#" + field, value)
        self.page.select_option("#quoteType", "Sliding gate")
        self.page.select_option("#quoteScope", "Repair")

    def send_quote(self):
        self.page.click("#quoteForm button[type=submit]")

    def save_draft_signed_out(self):
        self.go("get-a-quote.html")
        self.fill_quote()
        with self.page.expect_navigation():
            self.send_quote()
        self.page.wait_for_load_state("networkidle")

    def storage(self, page=None):
        return (page or self.page).evaluate("JSON.stringify([{...localStorage}, {...sessionStorage}])")

    def assert_no_pii_stored(self, page=None):
        data = self.storage(page).lower()
        assert not [m for m in MARKERS if m in data], data

    def age_draft(self, ms):
        self.page.evaluate("""ms => { const d = JSON.parse(sessionStorage.getItem('ap_quote_draft'));
            d.at = Date.now() - ms; sessionStorage.setItem('ap_quote_draft', JSON.stringify(d)); }""", ms)

    def expire_session(self):
        self.refresh_ok = False
        self.page.evaluate("""key => { const s = JSON.parse(localStorage.getItem(key));
            s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(key, JSON.stringify(s)); }""", TOKEN_KEY)


@pytest.fixture
def site(browser, base):
    s = Site(browser, base)
    yield s
    # Every test: no customer detail in any URL, whether page, asset or API.
    for method, url in s.requests:
        decoded = urllib.parse.unquote_plus(url).lower()
        assert not [m for m in MARKERS if m in decoded], (method, url)
    s.context.close()


def empty_quote(page):
    for field in PII:
        expect(page.locator("#" + field)).to_have_value("")


def test_draft_survives_login_and_is_sent_in_a_post_body(site):
    site.save_draft_signed_out()
    assert "customer-login" in site.page.url
    assert "zelda" not in site.page.evaluate("JSON.stringify({...localStorage})").lower()
    site.login()
    assert "get-a-quote" in site.page.url
    expect(site.page.locator("#quoteName")).to_have_value(PII["quoteName"])
    site.send_quote()
    expect(site.page.locator("#quoteDone")).to_be_visible()
    assert site.inserts[0]["name"] == PII["quoteName"]
    link = site.page.get_attribute("#quoteDone a", "href")
    assert not [m for m in MARKERS if m in urllib.parse.unquote(link).lower()]
    site.assert_no_pii_stored()


@pytest.mark.parametrize("logout_status", [204, 500])
def test_logout_removes_draft(site, logout_status):
    site.save_draft_signed_out()
    site.login()
    site.logout_status = logout_status
    site.go("customer-dashboard.html")
    with site.page.expect_navigation():
        site.page.click("#logout-btn")
    site.page.wait_for_load_state("networkidle")
    site.assert_no_pii_stored()
    assert TOKEN_KEY not in site.storage()
    site.go("get-a-quote.html")
    empty_quote(site.page)


def test_logout_in_another_tab_clears_form_and_pending_draft(site):
    site.save_draft_signed_out()  # tab 1 keeps an unclaimed draft
    other = site.context.new_page()
    first, site.page = site.page, other
    site.login()
    site.go("get-a-quote.html")
    site.fill_quote()  # signed-in form left open in tab 2
    third = site.context.new_page()
    site.page = third
    site.go("customer-dashboard.html")
    with third.expect_navigation():
        third.click("#logout-btn")
    expect(other.locator("#quoteNotice")).to_contain_text("signed out")
    empty_quote(other)
    site.page = first
    site.login("b@example.com")
    site.go("get-a-quote.html")
    empty_quote(first)
    site.assert_no_pii_stored(first)


def test_expired_session_on_page_load_clears_draft(site):
    site.save_draft_signed_out()
    site.login()
    site.expire_session()
    site.page.reload()
    site.page.wait_for_load_state("networkidle")
    expect(site.page.locator("#quoteNotice")).to_contain_text("signed out")
    empty_quote(site.page)
    site.assert_no_pii_stored()


def test_expired_session_on_submit_keeps_and_sends_nothing(site):
    site.login()
    site.go("get-a-quote.html")
    site.fill_quote()
    site.expire_session()
    site.send_quote()
    expect(site.page.locator("#quoteNotice")).to_contain_text("submit a new quote")
    empty_quote(site.page)
    assert site.inserts == [] and "get-a-quote" in site.page.url
    site.assert_no_pii_stored()


def test_rejected_token_on_insert_clears_draft(site):
    site.login()
    site.go("get-a-quote.html")
    site.fill_quote()
    site.insert_status = 401
    site.send_quote()
    expect(site.page.locator("#quoteNotice")).to_contain_text("signed out")
    empty_quote(site.page)
    site.assert_no_pii_stored()


def test_claimed_draft_is_never_shown_to_another_account(site):
    site.save_draft_signed_out()
    site.login("a@example.com")
    expect(site.page.locator("#quoteName")).to_have_value(PII["quoteName"])
    site.login("b@example.com")  # switch without pressing Sign out
    site.go("get-a-quote.html")
    empty_quote(site.page)
    site.assert_no_pii_stored()


def test_leaving_the_sign_in_flow_drops_unclaimed_draft(site):
    site.save_draft_signed_out()
    site.go("index.html")
    site.assert_no_pii_stored()
    site.login("b@example.com")
    assert "dashboard" in site.page.url


def test_expired_draft_is_rejected_after_login(site):
    site.save_draft_signed_out()
    site.age_draft(DAY + 1000)
    site.login()
    assert "get-a-quote" in site.page.url
    expect(site.page.locator("#quoteNotice")).to_contain_text("submit a new quote")
    empty_quote(site.page)
    site.assert_no_pii_stored()


def test_draft_under_24_hours_is_restored(site):
    site.save_draft_signed_out()
    site.age_draft(DAY - 60000)
    site.login()
    expect(site.page.locator("#quoteName")).to_have_value(PII["quoteName"])


def test_draft_expiring_while_page_is_open_is_not_sent(site):
    site.page.clock.install()
    site.save_draft_signed_out()
    site.age_draft(DAY - 60000)
    site.login()
    expect(site.page.locator("#quoteName")).to_have_value(PII["quoteName"])
    site.page.evaluate("const now = Date.now; Date.now = () => now() + 120000")
    site.send_quote()
    expect(site.page.locator("#quoteNotice")).to_contain_text("submit a new quote")
    empty_quote(site.page)
    assert site.inserts == []


def test_old_localstorage_draft_is_deleted_not_restored(site):
    site.go("privacy.html")
    site.page.evaluate("""localStorage.setItem('ap_quote_draft',
        JSON.stringify({at: Date.now(), fields: [['name', 'Zelda Privacytest']]}))""")
    site.login()
    assert "dashboard" in site.page.url
    site.assert_no_pii_stored()


def test_failed_send_keeps_no_pii_in_links_or_storage(site):
    site.login()
    site.go("get-a-quote.html")
    site.fill_quote()
    site.insert_status = 500
    site.send_quote()
    expect(site.page.locator("#quoteError a")).to_have_attribute("href", "https://wa.me/919344288223")
    expect(site.page.locator("#quoteName")).to_have_value(PII["quoteName"])
    site.assert_no_pii_stored()


FORMS = [("get-a-quote.html", "#quoteForm", "js/enquiry.js"),
         ("index.html", "#autopas24ContactForm", "main.js"),
         ("customer-login.html", "#login-form", "js/customer-auth.js"),
         ("customer-register.html", "#register-form", "js/customer-auth.js"),
         ("customer-forgot-password.html", "#forgot-form", "js/customer-auth.js"),
         ("customer-reset-password.html", "#reset-form", "js/customer-auth.js"),
         ("customer-dashboard.html", "#profile-form", "js/customer-auth.js"),
         ("admin.html", "#login", "js/admin.js")]


def try_to_submit(page, form):
    for box in page.locator(form + " input:visible:enabled").all():
        kind = box.get_attribute("type") or "text"
        if kind in ("checkbox", "radio"):
            continue
        box.fill({"email": "zelda@example.com", "tel": "9876501234"}.get(kind, "Zelda Privacytest"))
        box.press("Enter")
    before = page.url
    page.locator(form + " button:not([type=button])").click(force=True)
    page.wait_for_timeout(300)
    assert page.url == before and "?" not in page.url
    assert page.get_attribute(form, "method") == "post"
    expect(page.locator(form + " button:not([type=button])")).to_be_disabled()


@pytest.mark.parametrize("path,form,script", FORMS)
def test_javascript_disabled(no_js_browser, base, path, form, script):
    s = Site(no_js_browser, base)
    s.page.goto(base + path)
    message = s.page.locator("noscript p")  # get_by_text skips <noscript>
    expect(message).to_be_visible()
    expect(message).to_contain_text("nothing has been sent")
    try_to_submit(s.page, form)
    assert not [u for m, u in s.requests if "zelda" in u.lower() or m == "POST"]
    s.context.close()


SCRIPTS = [(p, f, s) for p, f, own in FORMS for s in
           [own] + ([] if p in ("index.html", "admin.html") else ["js/supabase-client.js", "assets/vendor/supabase/supabase.min.js"])
           + ([] if p in ("index.html", "admin.html") else ["js/quote-draft.js"])]


@pytest.mark.parametrize("path,form,script", SCRIPTS)
def test_failed_script_is_reported_and_form_stays_off(site, path, form, script):
    site.context.route("**/" + script, lambda route: route.abort())
    site.page.goto(site.base + path)
    expect(site.page.get_by_text("Part of this page did not load")).to_be_visible()
    try_to_submit(site.page, form)
    assert not [u for m, u in site.requests if m == "POST"]


@pytest.mark.parametrize("path,form,script", FORMS)
def test_forms_switch_on_when_scripts_load(site, path, form, script):
    if path == "customer-dashboard.html":
        site.login()
    site.go(path)
    expect(site.page.locator(form + " button:not([type=button])")).to_be_enabled()
    expect(site.page.get_by_text("Part of this page did not load")).to_be_hidden()


# Existing features still work.
def test_register_and_password_recovery_still_submit(site):
    for path, fields in [("customer-register.html", {"#full-name": "Test User", "#phone": "9000000000",
                                                     "#email": "new@example.com", "#password": "password123"}),
                         ("customer-forgot-password.html", {"#email": "new@example.com"})]:
        site.go(path)
        for selector, value in fields.items():
            site.page.fill(selector, value)
        with site.page.expect_request(lambda r: r.url.startswith(SUPABASE + "/auth/v1/") and r.method == "POST"):
            site.page.click("button[type=submit]")


def test_profile_save_still_works(site):
    site.login()
    site.page.fill("#profile-name", "Test User")
    site.page.click("#profile-form button[type=submit]")
    expect(site.page.locator("#auth-message")).to_contain_text("Profile saved")


def test_admin_login_still_works(site):
    site.go("admin.html")
    site.page.fill("#email", "a@example.com")
    site.page.fill("#password", "password123")
    site.page.click("#login button")
    expect(site.page.locator("#panel")).to_be_visible()


def test_homepage_contact_form_still_opens_whatsapp(browser, base):
    # Unchanged by design: this opens WhatsApp with the message pre-filled in the link.
    s = Site(browser, base)
    s.go("index.html")
    for name in ("name", "phone", "subject", "message"):
        s.page.fill(f"#autopas24ContactForm [name={name}]", "Example 123")
    s.page.fill("#autopas24ContactForm [name=email]", "test@example.com")
    with s.page.expect_popup():
        s.page.click("#contactSubmit")
    expect(s.page.locator("#contactSuccess")).to_contain_text("WhatsApp opened")
    s.context.close()
