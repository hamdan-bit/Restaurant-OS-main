from pathlib import Path
import os, sys, time
from playwright.sync_api import sync_playwright, expect
from workspace_mock import data, user, mock

url = "http://127.0.0.1:5175"
out = Path(os.getenv("TMPDIR", "/tmp")) / "ui003"
out.mkdir(exist_ok=True)
errors = []
records = [
    dict(
        data["order"],
        id=str(i),
        order_reference=f"FP-{2140-i}",
        created_at=f"2026-12-15T{15-i:02d}:20:00Z",
        status=["SERVED", "COLLECTED", "CANCELLED", "SERVED", "REJECTED"][i % 5],
        total=[
            42500,
            9000,
            0,
            16000,
            28500,
            8000,
            123000,
            17500,
            6000,
            9100,
            32000,
            4500,
            160000,
            None,
        ][i],
        customer_name=(
            ["Alex", "Sam", "Jamie"][i % 3] if i != 6 else "Sample name " * 18
        ),
        customer_phone=f"0000{i:03d}",
        order_type="REMOTE" if i % 2 == 0 else "DINE_IN",
    )
    for i in range(14)
]


def route(r):
    if r.request.url.startswith("http://127.0.0.1:54321/rest/v1/orders?"):
        time.sleep(0.35)
        r.fulfill(json=records, headers={"Access-Control-Allow-Origin": "*"})
    elif r.request.url.startswith("http://127.0.0.1:54321/rest/v1/payments?"):
        r.fulfill(
            json=[
                dict(order_id=str(i), status="CONFIRMED") for i in [0, 1, 3, 5, 6, 8]
            ],
            headers={"Access-Control-Allow-Origin": "*"},
        )
    else:
        mock(r, url)


def shot(name):
    p.wait_for_timeout(200)
    p.screenshot(path=out / (name + ".png"), animations="disabled")
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), name


def button(name):
    return p.get_by_role("button", name=name, exact=True)


def form():
    p.goto(url + "/tests/fixtures/internal/form.html")
    p.wait_for_timeout(1000)
    p.reload()
    launch = button("Edit sample item")
    launch.click()
    name = p.get_by_label("Item name", exact=False)
    price = p.get_by_label("Price", exact=False)
    name.fill("")
    price.fill("-5")
    button("Save changes").click()
    expect(p.get_by_text("Enter an item name")).to_be_visible()
    expect(p.get_by_text("Use zero or a positive price")).to_be_visible()
    name.fill("Reject")
    price.fill("0")
    p.get_by_role("combobox", name="Category").click()
    p.get_by_role("option", name="Breakfast").click()
    station = p.get_by_role("combobox", name="Preparation station")
    station.fill("Coffee")
    p.keyboard.press("ArrowDown")
    p.keyboard.press("Enter")
    expect(station).to_have_value("Coffee counter")
    p.locator("input[type=date]").fill("2026-12-21")
    p.get_by_text("Available to order").click()
    name.press("Enter")
    expect(p.get_by_text("Save rejected.", exact=False)).to_be_visible()
    expect(name).to_have_value("Reject")
    expect(price).to_have_value("0")
    shot("form-error")
    p.keyboard.press("Escape")
    expect(p.get_by_text("Discard changes?", exact=True)).to_be_visible()
    shot("confirm")
    p.keyboard.press("Escape")
    expect(name).to_have_value("Reject")
    button("Cancel").click()
    button("Discard changes").click()
    expect(launch).to_be_focused()
    launch.click()
    expect(name).to_have_value("Spiced milk tea")
    button("Save changes").dblclick()
    expect(launch).to_be_focused()
    expect(p.locator("output")).to_have_text("Save attempts: 2")
    p.set_viewport_size({"width": 390, "height": 844})
    p.get_by_label("Workspace appearance").select_option("dark")
    launch.click()
    name.focus()
    shot("mobile-form")
    button("Cancel").click()
    expect(launch).to_be_focused()
    print(
        "PASS validation, keyboard, rejected save, discard, focus, double click, mobile form"
    )


def grid():
    p.goto(url + "/login")
    p.locator("input[type=email]").first.fill(user["email"])
    p.locator("input[type=password]").first.fill("LocalOnly123!")
    p.get_by_label("Keep me signed in").check(force=True)
    p.locator("button.login-submit").click()
    p.wait_for_selector(".owner-page")
    p.goto(url + "/manager/orders/history")
    view = button("View FP-2140")
    expect(view).to_be_visible()
    shot("desktop")
    view.focus()
    p.keyboard.press("Enter")
    expect(p.get_by_role("dialog", name="Order summary")).to_be_visible()
    shot("summary")
    p.keyboard.press("Escape")
    expect(view).to_be_focused()
    button("Columns").click()
    p.get_by_label("Context", exact=True).click()
    p.keyboard.press("Escape")
    expect(p.get_by_role("columnheader", name="Context")).to_have_count(0)
    button("Columns").click()
    p.get_by_label("Context", exact=True).click()
    p.keyboard.press("Escape")
    p.locator("[role=columnheader][data-field=total]").click()
    p.wait_for_timeout(200)
    cells = p.locator("[role=gridcell][data-field=total]").all_inner_texts()
    assert "—" in cells[0] and "0" in cells[1] and "4,500" in cells[2], cells
    button("Go to next page").click()
    expect(p.get_by_text("11–14 of 14")).to_be_visible()
    search = p.get_by_role("searchbox")
    search.fill("0000006")
    expect(button("View FP-2134")).to_be_visible()
    search.fill("nobody-here")
    expect(button("Clear filters")).to_be_visible()
    button("Clear filters").click()
    p.get_by_role("combobox", name="Status").click()
    p.get_by_role("option", name="Rejected").click()
    expect(button("View FP-2136")).to_be_visible()
    p.get_by_role("combobox", name="Status").click()
    p.get_by_role("option", name="All statuses").click()
    p.get_by_label("Workspace appearance").select_option("dark")
    shot("dark")
    for width in [390, 320, 768, 1024]:
        p.set_viewport_size({"width": width, "height": 844})
        expect(p.get_by_text("Open order").first).to_be_visible()
        shot("mobile-" + str(width))
        if width == 390:
            p.get_by_role("combobox", name="Sort by").click()
            p.get_by_role("option", name="Lowest total").click()
            expect(p.get_by_text("FP-2138", exact=True)).to_be_visible()
            expect(p.get_by_text("Open order").first).to_be_in_viewport()
            p.get_by_role("combobox", name="Sort by").click()
            p.get_by_role("option", name="Newest first").click()
        search.fill("0000006")
        expect(p.get_by_text("Open order")).to_be_visible()
        shot("long-" + str(width))
        search.fill("")
    records.clear()
    button("Refresh").click()
    expect(p.locator(".fp-grid-pending")).to_have_count(1)
    expect(p.locator(".MuiLinearProgress-root,.food-loader")).to_have_count(0)
    expect(p.get_by_text("No records yet")).to_be_visible()
    print(
        "PASS grid, sort, pagination, filters, visibility, drawer, focus, mobile cards, loading and empty"
    )


with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"]
    )
    p = b.new_page(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
    p.set_default_timeout(10000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.route("**/*", route)
    p.route_web_socket("**/*", lambda ws: None)
    try:
        (form if sys.argv[1] == "form" else grid)()
        assert not errors, errors
    except Exception:
        print(errors, p.locator("body").inner_text()[:500])
        p.screenshot(path=out / ("failed-" + sys.argv[1] + ".png"))
        raise
    finally:
        p.close()
        b.close()
