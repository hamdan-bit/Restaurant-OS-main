from pathlib import Path
import os, json
from playwright.sync_api import sync_playwright, expect
from workspace_mock import mock, user, data

url = "http://127.0.0.1:5175"
dest = Path(os.getenv("TMPDIR", "/tmp")) / "ui002"
dest.mkdir(exist_ok=True)
routes = json.load(open("tests/fixtures/internal/routes.json"))
errors = []


def shot(key):
    p.screenshot(path=dest / f"{key}-{w}.png", animations="disabled")


def check_width():
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
        p.url,
        w,
        p.evaluate("document.documentElement.scrollWidth"),
    )


def drawer():
    if w <= 900:
        toggle.focus()
        p.keyboard.press("Enter")
        expect(side).to_be_visible()


def dismiss():
    p.keyboard.press("Escape")
    expect(p.locator("[role=dialog]")).to_have_count(0)


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"]
    )
    p = b.new_page(reduced_motion="reduce")
    p.set_default_timeout(5000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", lambda route: mock(route, url))
    p.route_web_socket("**/*", lambda ws: None)
    p.goto(url + "/login")
    p.locator("input[type=email]").first.fill(user["email"])
    p.locator("input[type=password]").first.fill("LocalOnly123!")
    p.get_by_label("Keep me signed in").check(force=True)
    p.locator("button.login-submit").click()
    p.wait_for_selector(".owner-page")
    toggle = p.locator(".menu-toggle")
    side = p.locator(".fp-side")
    links = p.locator(".fp-links a")
    search = p.get_by_label("Find a page")
    original = data["restaurant"]["name"]
    for w in [1440, 390, 768, 1024]:
        p.set_viewport_size({"width": w, "height": 960 if w > 1024 else 844})
        data["restaurant"]["name"] = (
            original
            if w != 768
            else original
            + " Kabale International Restaurant and Conference Centre " * 3
        )
        for role, expected in routes.items():
            p.goto(url + "/" + role)
            p.wait_for_selector("." + role + "-page")
            p.wait_for_timeout(100)
            check_width()
            shot(role)
            drawer()
            assert links.evaluate_all("els=>els.map(e=>e.pathname)") == expected
            expect(p.locator(".fp-links a.active")).to_have_count(1)
            expect(p.locator(".fp-links b")).to_have_text("3")
            if w <= 900:
                shot(role + "-drawer")
                p.locator(".fp-logo").focus()
                p.keyboard.press("Shift+Tab")
                expect(p.locator(".fp-side-foot button")).to_be_focused()
                dismiss()
                expect(toggle).to_be_focused()
                expect(side).to_have_count(0)
            else:
                expect(side).to_have_css("width", "248px")
                toggle.click()
                expect(side).to_have_css("width", "72px")
                shot(role + "-rail")
                p.reload()
                p.wait_for_selector("." + role + "-page")
                expect(side).to_have_css("width", "72px")
                toggle.click()
            p.locator(".fp-search").focus()
            p.keyboard.press("Control+k")
            expect(search).to_be_focused()
            results = p.locator(".fp-tools nav a")
            assert results.evaluate_all("els=>els.map(e=>e.pathname)") == expected
            shot(role + "-palette")
            search.fill("reservations")
            expect(results).to_have_count(0)
            search.fill(
                {
                    "owner": "menu inventory",
                    "manager": "order invoices",
                    "platform": "invoices",
                }[role]
            )
            expect(results).to_have_count(1)
            p.keyboard.press("ArrowDown")
            expect(results.first).to_be_focused()
            dismiss()
            expect(p.locator(".fp-search")).to_be_focused()
            drawer()
            p.locator(".fp-side-foot button").click()
            expect(p.locator(".fp-tools h3")).to_have_count(3)
            dismiss()
            p.keyboard.press("Meta+k")
            search.fill(
                {"owner": "staff", "manager": "kitchen", "platform": "tenant accounts"}[
                    role
                ]
            )
            target = results.first.get_attribute("href")
            p.keyboard.press("Enter")
            p.wait_for_url(url + target)
            p.go_back()
            p.wait_for_url(url + "/" + role)
            p.go_forward()
            p.wait_for_url(url + target)
            p.reload()
            drawer()
            expect(p.locator(".fp-links a.active")).to_have_attribute("href", target)
            print("PASS", role, w, flush=True)
        if w == 1440:
            p.set_viewport_size({"width": w, "height": 430})
            links.last.focus()
            expect(links.last).to_be_in_viewport()
            shot("short")
            p.set_viewport_size({"width": w, "height": 960})
            p.get_by_label("Workspace appearance").select_option("dark")
            shot("dark")
            p.get_by_label("Workspace appearance").select_option("light")
    p.set_viewport_size({"width": 1440, "height": 960})
    p.goto(url + "/owner")
    p.wait_for_selector(".owner-page")
    for role, paths in routes.items():
        p.goto(url + "/" + role)
        p.wait_for_selector("." + role + "-page")
        for path in paths:
            p.locator('.fp-links a[href="' + path + '"]').click()
            p.wait_for_url(url + path)
            expect(p.locator(".fp-links a.active")).to_have_attribute("href", path)
            expect(p.locator(".shell-content h1").first).to_be_visible()
            assert (
                "unavailable"
                not in p.locator(".shell-content h1").first.inner_text().lower()
            ), path
            print("ROUTE", path, flush=True)
    p.locator(".shell-user").click()
    p.locator(".profile-edit-button").click()
    expect(p.get_by_role("dialog", name="Edit profile")).to_be_visible()
    dismiss()
    expect(p.locator(".shell-user")).to_be_focused()
    p.wait_for_timeout(400)
    assert not errors, errors
    p.close()
    b.close()
    print("UI002 COMPLETE")
