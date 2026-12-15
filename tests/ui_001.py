from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import json, os, sys, datetime

assert len(sys.argv) == 2 and sys.argv[1] in ("base", "after")
base = sys.argv[1] == "base"
url = "http://127.0.0.1:" + ("5174" if base else "5175")
dest = Path(os.getenv("TMPDIR", "/tmp")) / sys.argv[1]
dest.mkdir(exist_ok=True)
data = json.load(open("tests/fixtures/internal/workspace.json"))
user = data["user"]


def mock(r):
    u = urlparse(r.request.url)
    if u.netloc == url.split("//")[1]:
        return r.continue_()
    if u.netloc != "127.0.0.1:54321":
        return r.abort()
    k = u.path.split("/")[-1]
    result = {
        "token": dict(
            user=user,
            token_type="bearer",
            expires_in=3600,
            access_token="local-only",
            refresh_token="fixture",
        ),
        "user": user,
        "is_platform_user": bool(
            r.request.post_data and "required_role" in r.request.post_data
        ),
        "has_tenant_permission": True,
        "restaurants": [dict(data["restaurant"], owner_user_id=user["id"])],
        "orders": [
            dict(
                data["order"],
                id=str(i),
                order_reference="FP-102" + str(i),
                status=s,
                created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            )
            for i, s in enumerate(["RECEIVED", "PREPARING", "READY", "SERVED"])
        ],
    }.get(k, [])
    r.fulfill(
        json=result,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "GET,POST,OPTIONS,HEAD",
        },
    )


def snap(name):
    p.evaluate("document.fonts.ready")
    p.wait_for_timeout(700)
    p.screenshot(path=dest / (name + str(w) + ".png"), animations="disabled")
    print(name, w, p.url, p.locator("body").inner_text()[:50], flush=True)


def auth():
    p.goto(url + "/login")
    p.locator("input[type=email]").first.wait_for()
    snap("login")
    style = p.locator(".login-submit").first.evaluate(
        "e=>JSON.stringify([...getComputedStyle(e)].map(k=>[k,getComputedStyle(e)[k]]))"
    )
    (dest / f"login{w}.json").write_text(style)


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"]
    )
    for w in [1440, 390]:
        p = b.new_page(
            viewport=dict(width=w, height=960 if w > 400 else 844),
            reduced_motion="reduce",
        )
        p.set_default_timeout(15000)
        p.on("pageerror", lambda e: print("ERROR", e.stack, flush=True))
        p.route("**/*", mock)
        p.route_web_socket("**/*", lambda ws: None)
        p.set_default_timeout(15000)
        for path in ["", "signup", "forgot-password", "r/lakeside"]:
            p.goto(url + "/" + path)
            snap(path.split("/")[-1] or "home")
        auth()
        p.locator("input[type=email]").first.fill(user["email"])
        p.locator("input[type=password]").first.fill("LocalOnly123!")
        p.get_by_label("Keep me signed in").check(force=True)
        p.locator("button.login-submit").click()
        try:
            p.wait_for_selector(".owner-page")
        except:
            print(p.url, p.locator("body").inner_text()[:500])
            raise
        for role in ["owner", "manager", "platform"]:
            if role != "owner":
                p.goto(url + "/" + role)
            p.wait_for_selector("." + role + "-page")
            snap(role)
            if not base:
                picker = p.get_by_label("Workspace appearance")
                picker.select_option("dark")
                snap(role + "-dark")
                assert p.locator(".fp-workspace").get_attribute("data-theme") == "dark"
                assert p.evaluate(
                    "document.documentElement.scrollWidth<=innerWidth"
                ), role
                if role == "owner":
                    p.reload()
                    p.wait_for_selector(".owner-page")
                    assert picker.input_value() == "dark"
                    p.locator(".menu-toggle").click()
                    p.keyboard.press("Escape")
                    p.wait_for_selector(".app-sidebar.is-open", state="hidden")
                    p.locator(".shell-user").click()
                    snap("profile-dark")
                    p.keyboard.press("Escape")
                if role != "platform":
                    picker.select_option("light")
        if base:
            p.locator(".shell-user").click()
            p.locator(".profile-signout").click()
            p.wait_for_url(url + "/")
            p.goto(url + "/login")
            p.locator("input[type=email]").first.wait_for()
            snap("return-login")
        if not base:
            assert p.locator(".fp-workspace").count() == 1
            p.locator(".shell-user").click()
            p.locator(".profile-signout").click()
            p.wait_for_url(url + "/")
            p.goto(url + "/login")
            p.locator("input[type=email]").first.wait_for()
            snap("return-login")
            assert not p.locator(".fp-workspace").count()
            p.goto(url + "/tests/fixtures/internal/preview.html")
            p.wait_for_timeout(1200)
            p.reload()
            picker = p.get_by_label("Workspace appearance")
            picker.select_option("system")
            p.emulate_media(color_scheme="dark")
            p.wait_for_selector(".fp-workspace[data-theme=dark]")
            p.emulate_media(color_scheme="light")
            p.wait_for_selector(".fp-workspace[data-theme=light]")
            for mode in ["dark", "light"]:
                p.get_by_label("Workspace appearance").select_option(mode)
                p.locator("input").first.focus()
                snap("preview-" + mode)
        p.close()
