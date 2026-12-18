"""Run against a local fixture-only preview. Block all off-origin HTTP and sockets."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from workspace_mock import data, mock, user

url = "http://127.0.0.1:5175"
out = Path(os.getenv("TMPDIR", "/tmp")) / "ui004"
out.mkdir(exist_ok=True)
headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
           "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS,HEAD"}
reads, writes, errors = [], [], []
hold = False
available = True
rows = [dict(data["order"], id=str(i), order_reference=f"FP-{2140-i}",
             status="SERVED", created_at=f"2026-12-15T{14-i:02d}:20:00Z",
             customer_name=["Alex", "Sam", "Jamie"][i % 3], total=12500 + i * 1500)
        for i in range(8)]


def route(r):
    u = urlparse(r.request.url)
    if u.netloc == "127.0.0.1:54321":
        if r.request.method == "OPTIONS":
            return r.fulfill(headers=headers, body="")
        if u.path == "/rest/v1/orders":
            if hold:
                reads.append(r)
                return
            return r.fulfill(headers=headers, json=rows)
        if u.path == "/rest/v1/menu_items":
            if r.request.method == "PATCH":
                writes.append(r)
                return
            return r.fulfill(headers=headers, json=[dict(id="tea", name="Spiced tea",
                                                          is_available=available)])
    mock(r, url)


def wait_for(condition):
    for _ in range(200):
        if condition():
            return
        p.wait_for_timeout(25)
    raise AssertionError("Request did not arrive")


def shot(name):
    p.screenshot(path=out / (name + ".png"), animations="disabled")


def event(name):
    p.evaluate("name => window.dispatchEvent(new Event(name))", name)


def check():
    global hold, available
    p.goto(url + "/login")
    p.locator("input[type=email]").first.fill(user["email"])
    p.locator("input[type=password]").first.fill("LocalOnly123!")
    p.get_by_label("Keep me signed in").check(force=True)
    p.locator("button.login-submit").click()
    p.wait_for_selector(".owner-page")
    hold = True
    p.goto(url + "/manager/orders/history")
    wait_for(lambda: reads)
    expect(p.locator(".fp-pending").first).to_be_visible()
    expect(p.locator(".fp-loading-rows,.food-loader,.workspace-skeleton-card")).to_have_count(0)
    assert p.locator(".fp-pending").first.evaluate("el => el.getAnimations({subtree:true}).length") == 0
    expect(p.locator("main time")).to_have_count(0)
    shot("loading")
    reads.pop().fulfill(status=400, headers=headers, json={"message": "Read unavailable"})
    retry = p.get_by_role("button", name="Retry")
    expect(retry).to_be_visible()
    expect(p.locator("main time")).to_have_count(0)
    hold = False
    retry.click()
    row = p.get_by_role("button", name="View FP-2140")
    expect(row).to_be_visible()
    p.wait_for_timeout(400)
    before = row.bounding_box()
    stamp = p.locator("main time").first
    original = stamp.get_attribute("datetime")
    hold = True
    refresh = p.get_by_role("button", name="Refresh", exact=True)
    refresh.click()
    wait_for(lambda: reads)
    expect(refresh).to_be_disabled()
    expect(p.locator(".fp-grid-pending")).to_have_count(1)
    expect(p.locator(".MuiLinearProgress-root,.food-loader")).to_have_count(0)
    assert row.bounding_box() == before
    search = p.get_by_role("searchbox")
    search.focus()
    shot("refresh")
    reads.pop().fulfill(status=400, headers=headers, json={"message": "Read unavailable"})
    expect(retry).to_be_visible()
    expect(row).to_be_visible()
    expect(search).to_be_focused()
    assert stamp.get_attribute("datetime") == original
    event("offline")
    expect(p.get_by_text("Browser offline")).to_be_visible()
    shot("offline")
    event("online")
    wait_for(lambda: reads)
    event("online")
    wait_for(lambda: len(reads) == 2)
    reads.pop().fulfill(headers=headers, json=rows)
    expect(retry).to_have_count(0)
    reads.pop().fulfill(headers=headers, json=[])
    p.wait_for_timeout(200)
    expect(row).to_be_visible()
    expect(search).to_be_focused()
    assert stamp.get_attribute("datetime") != original
    print("PASS slow load, initial failure, retry, stable rows, focus, offline, reconnect, stale response")
    hold = False
    p.get_by_text("86 / Stock", exact=False).first.click()
    stock = p.locator(".fp-stock-panel button").first
    stock.evaluate("el => { el.click(); el.click() }")
    wait_for(lambda: writes)
    expect(stock).to_be_disabled()
    expect(p.locator(".fp-notice")).to_have_count(0)
    writes[0].fulfill(status=400, headers=headers, json={"message": "Stock update rejected"})
    failure = p.get_by_role("alert").filter(has_text="Stock update rejected")
    expect(failure).to_be_visible()
    event("online")
    p.wait_for_timeout(350)
    expect(failure).to_be_visible()
    assert len(writes) == 1
    expect(p.locator(".fp-notice")).to_have_count(0)
    stock.click()
    wait_for(lambda: len(writes) == 2)
    available = False
    search.focus()
    writes[1].fulfill(headers=headers, status=204, body="")
    notice = p.locator('[role=status][aria-live=polite] .fp-notice')
    expect(notice).to_have_count(1)
    expect(stock).to_contain_text("Sold out")
    expect(search).to_be_focused()
    expect(failure).to_have_count(0)
    shot("success")
    assert len(writes) == 2
    print("PASS duplicate click, failed write retained across refresh, no automatic write retry, one polite success")
    p.evaluate("""() => {
      window.entries = [];
      const original = Element.prototype.animate;
      Element.prototype.animate = function(frames, options) {
        if (this.matches('main.shell-content')) window.entries.push(options.duration);
        return original.call(this, frames, options)
      }
    }""")
    def go(path):
        p.locator('.fp-links a[href="/manager/' + path + '"]').first.evaluate("a => a.click()")
        p.wait_for_url(url + "/manager/" + path)
    go("orders/incoming")
    go("kitchen")
    go("orders/history")
    expect(row).to_be_visible()
    p.wait_for_timeout(300)
    assert p.evaluate("entries") == [], p.evaluate("entries")
    event("online")
    p.wait_for_timeout(350)
    assert p.evaluate("entries") == [], p.evaluate("entries")
    p.emulate_media(reduced_motion="reduce")
    go("orders/incoming")
    go("orders/history")
    expect(row).to_be_visible()
    assert p.evaluate("entries") == [], p.evaluate("entries")
    p.get_by_label("Workspace appearance").select_option("dark")
    p.set_viewport_size({"width": 390, "height": 844})
    p.wait_for_timeout(350)
    if stock.is_visible():
        p.get_by_text("Hide 86 / Stock").click()
    event("offline")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert p.locator("main").evaluate("el => el.getAnimations({subtree:true}).length") == 0
    shot("mobile")
    p.goto(url + "/platform/health")
    expect(p.get_by_text("Not monitored", exact=True)).to_have_count(2)
    expect(p.get_by_text("Operational", exact=True)).to_have_count(0)
    print("PASS rapid navigation without page transitions, reconnect without replay, reduced motion, mobile width, health labels")


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"])
    p = b.new_page(viewport={"width": 1440, "height": 1000})
    p.set_default_timeout(10000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", route)
    p.route_web_socket("**/*", lambda ws: None)
    try:
        check()
        assert not errors, errors
    except Exception:
        print(errors, p.locator("body").inner_text()[:700])
        shot("failed")
        raise
    finally:
        b.close()
