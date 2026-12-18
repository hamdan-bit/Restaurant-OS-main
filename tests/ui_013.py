"""UI-013 public customer flow, entirely isolated synthetic browser data."""
import os, json, re
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from ui_015_fonts import assert_brand_fonts
from ui_016_glass import assert_glass
from ui_019_motion_helpers import monitor_surface_motion, assert_stable

url = "http://127.0.0.1:5175"
out = Path(os.getenv("TMPDIR", "/tmp")) / "ui013"
out.mkdir(exist_ok=True)
headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
           "Access-Control-Allow-Methods": "GET,POST,OPTIONS,HEAD"}
restaurant = dict(id="fixture-a", name="Fixture Garden Cafe", public_slug="fixture-cafe",
                  logo_url=None, address="Fixture Avenue", phone=None, currency="UGX",
                  status="ACTIVE", latitude=None, longitude=None)
other = dict(restaurant, id="fixture-b", name="Fixture Other Cafe", public_slug="other-cafe")
empty = dict(restaurant, id="fixture-empty", name="Fixture Empty Cafe", public_slug="empty-cafe")
categories = [
    dict(id="meals", restaurant_id="fixture-a", name="Meals", is_published=True, sort_order=1),
    dict(id="drinks", restaurant_id="fixture-a", name="Drinks", is_published=True, sort_order=2),
]
group = dict(id="portion", name="Portion", required=True, maxSelect=1,
             options=[dict(id="regular", name="Regular", priceDelta=0),
                      dict(id="large", name="Large", priceDelta=1500)])
def item(id, name, category, price, tags, image=None, groups=None, rid="fixture-a"):
    return dict(id=id, restaurant_id=rid, category_id=category, name=name,
                description=f"Fixture {name} description", price=price, dietary_tags=tags,
                image_url=image, modifier_groups=groups or [], is_available=True, is_published=True,
                happy_hour_price=None, happy_hour_start=None, happy_hour_end=None)
items = [
    item("bowl", "Garden bowl", "meals", 7500, ["VEGAN"], groups=[group]),
    item("tea", "Spiced tea", "drinks", 3000, ["VEGAN"], url+"/broken-menu-photo.jpg"),
    item("meal", "Grilled meal", "meals", 12000, ["HALAL"], url+"/images/auth-table-service.jpg"),
    item("side", "House side", None, 2500, []),
]
other_items = [item("other-item", "Other cafe dish", None, 5000, [], rid="fixture-b")]
order_requests, payment_requests, status_requests, errors, unexpected = [], [], [], [], []
reject_once = True
orders = {}
def status(order_id, ref, kind, total, lines):
    return dict(orderId=order_id, orderReference=ref, orderType=kind, status="PREPARING",
                total=total, currency="UGX", restaurantName=restaurant["name"], customerName=None,
                notes=None, createdAt="2026-12-17T10:00:00Z", acceptedAt=None,
                completedAt=None, updatedAt="2026-12-17T10:00:00Z",
                paymentStatus="PENDING" if kind=="REMOTE" else None, paymentMethod=None,
                paidAmount=0, remainingAmount=total, items=lines)
def handler(route):
    global reject_once
    u=urlparse(route.request.url); method=route.request.method
    if u.netloc == urlparse(url).netloc:
        if u.path == "/broken-menu-photo.jpg":
            return route.fulfill(status=404, body="")
        return route.continue_()
    if u.netloc != "127.0.0.1:54321":
        return route.abort()
    if method == "OPTIONS":
        return route.fulfill(headers=headers, body="")
    path=u.path
    body=route.request.post_data_json if method=="POST" and route.request.post_data else {}
    def reply(value, code=200):
        return route.fulfill(status=code, headers=headers, json=value)
    if path.endswith("/get_public_restaurant"):
        result={"fixture-cafe":restaurant,"other-cafe":other,"empty-cafe":empty}.get(body.get("restaurant_slug"))
        return reply(result if result else {"message":"Restaurant is unavailable"},200 if result else 404)
    if path.endswith("/menu_categories") or path.endswith("/menu_items"):
        assert method=="GET"
        rid=parse_qs(u.query).get("restaurant_id",[""])[0].removeprefix("eq.")
        assert rid in ("fixture-a","fixture-b","fixture-empty"),rid
        if path.endswith("/menu_categories"):
            return reply(categories if rid=="fixture-a" else [])
        return reply(items if rid=="fixture-a" else other_items if rid=="fixture-b" else [])
    if path.endswith("/get_public_loyalty_balance"):
        return reply(dict(pointsBalance=0,lifetimePoints=0,pointValue=50))
    if path.endswith("/public-order"):
        order_requests.append(body)
        if reject_once:
            reject_once=False
            return reply({"error":"Fixture order rejected"},400)
        kind=body["orderType"]
        ident="fixture-dine" if kind=="DINE_IN" else "fixture-remote"
        ref="FP-FIXTURE-DINE" if kind=="DINE_IN" else "FP-FIXTURE-REMOTE"
        lines=[]
        for line in body["items"]:
            record=next(x for x in items if x["id"]==line["menuItemId"])
            unit=record["price"]+sum(m["priceDelta"] for m in line.get("modifiers",[]))
            lines.append(dict(menuItemId=record["id"],itemName=record["name"],quantity=line["quantity"],
                              unitPrice=unit,lineTotal=unit*line["quantity"],selectedModifiers=line.get("modifiers",[]),
                              notes=line.get("notes")))
        total=sum(x["lineTotal"] for x in lines)
        orders[ident]=status(ident,ref,kind,total,lines)
        return reply(dict(orderId=ident,orderReference=ref,total=total,paymentRequired=kind=="REMOTE"))
    if path.endswith("/get_public_order_status"):
        status_requests.append(body)
        record=orders.get(body["requested_order_id"])
        if not record or record["orderReference"]!=body["requested_order_reference"]:
            return reply({"message":"Fixture reference not found"},404)
        return reply(record)
    if path.endswith("/public-payment-checkout"):
        payment_requests.append(body)
        record=orders[body["orderId"]]
        assert body["orderReference"]==record["orderReference"]
        amount=body.get("splitAmount",record["remainingAmount"])
        record["paidAmount"]+=amount; record["remainingAmount"]-=amount
        record["paymentStatus"]="PARTIAL" if record["remainingAmount"]>0 else "CONFIRMED"
        return reply(dict(paymentId="fixture-payment",orderId=body["orderId"],
                          paymentStatus=record["paymentStatus"],orderStatus=record["status"],
                          paidAmount=record["paidAmount"],remainingAmount=record["remainingAmount"]))
    if path.startswith("/auth/v1/"):
        return reply({"message":"No fixture session"},401)
    unexpected.append((method,path)); return route.abort()

def shot(page,name,width=1440,height=980):
    page.set_viewport_size(dict(width=width,height=height)); page.wait_for_timeout(180)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),name
    bounds=page.locator(".public-header").bounding_box()
    assert bounds and bounds["x"]>=-1 and bounds["x"]+bounds["width"]<=width+1
    page.screenshot(path=out/(name+".png"),animations="disabled")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--disable-gpu"])
    page=browser.new_page(viewport=dict(width=1440,height=980),reduced_motion="reduce")
    monitor_surface_motion(page)
    page.set_default_timeout(15000)
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*",handler); page.route_web_socket("**/*",lambda ws:None)
    try:
        query="?qrToken=fixture-qr&tableId=fixture-table&seatId=fixture-seat"
        root=url+"/r/fixture-cafe"
        page.goto(root+query)
        expect(page.get_by_role("heading",name="Garden bowl")).to_be_visible()
        assert_brand_fonts(page, "public ordering")
        assert_glass(page, "public ordering", '.public-ordering', '.public-hero')
        expect(page.locator(".menu-card")).to_have_count(4)
        expect(page.locator(".menu-card").filter(has_text="Spiced tea").locator(".menu-image-placeholder")).to_be_visible()
        shot(page,"menu-desktop")
        page.locator(".menu-section").first.scroll_into_view_if_needed()
        page.evaluate("window.scrollBy(0, -90)")
        shot(page,"menu-results-desktop")
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.get_by_role("searchbox",name="Search menu").fill("garden")
        expect(page.locator(".menu-card")).to_have_count(1)
        page.get_by_label("Category",exact=True).select_option("drinks")
        expect(page.get_by_role("heading",name="No matching menu items")).to_be_visible()
        page.get_by_role("button",name="Clear filters").click()
        page.get_by_role("button",name="Vegan",exact=True).click()
        expect(page.get_by_role("button",name="Vegan",exact=True)).to_have_attribute("aria-pressed","true")
        colors=page.locator(".dietary-filter-pill").evaluate_all("els => els.map(el => getComputedStyle(el).backgroundColor)")
        assert colors[0]!=colors[1] and colors[1]!=colors[2],colors
        expect(page.locator(".menu-card")).to_have_count(2)
        page.get_by_label("Category",exact=True).select_option("meals")
        expect(page.locator(".menu-card")).to_have_count(1)
        page.get_by_role("button",name="Clear filters").click()
        page.get_by_label("Category",exact=True).select_option("OTHER")
        expect(page.get_by_role("heading",name="House side")).to_be_visible()
        expect(page.locator(".menu-card")).to_have_count(1)
        page.get_by_role("button",name="Clear filters").click()
        shot(page,"menu-mobile",390,844);shot(page,"menu-320",320,720)
        page.locator(".menu-card").first.scroll_into_view_if_needed()
        shot(page,"menu-results-mobile",390,844)
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.evaluate("document.documentElement.dataset.theme='dark'")
        assert_glass(page, "public ordering dark", ".public-ordering", ".public-hero")
        # Dark glass must pair with light on-surface text, not the former light-theme ink.
        assert page.locator('.public-hero h1').evaluate("e=>getComputedStyle(e).color") == 'rgb(248, 242, 236)'
        assert page.locator('.menu-card .header').first.evaluate("e=>getComputedStyle(e).color") == 'rgb(248, 242, 236)'
        assert page.locator('.menu-card .description').first.evaluate("e=>getComputedStyle(e).color") == 'rgb(216, 205, 195)'
        assert page.locator('.dietary-filter-pill.is-selected').evaluate("e=>getComputedStyle(e).backgroundColor") == 'rgb(140, 48, 27)'
        # The actual menu actions and cart inherit Semantic UI's generic root cascade.
        def control_colors(locator):
            return locator.evaluate("e=>{const s=getComputedStyle(e);return [s.color,s.backgroundColor]}")
        primary=page.locator('.menu-card-actions .ui.primary.button')
        assert primary.count()>=2
        for button in primary.all():
            assert control_colors(button)==['rgb(255, 255, 255)','rgb(140, 48, 27)'], control_colors(button)
        cart_link=page.locator('.ui.button.cart-link')
        assert control_colors(cart_link)==['rgb(248, 242, 236)','rgb(43, 37, 32)'], control_colors(cart_link)
        page.set_viewport_size({'width':1440,'height':980})
        primary.first.hover()
        assert control_colors(primary.first)==['rgb(255, 255, 255)','rgb(162, 60, 36)'], control_colors(primary.first)
        page.mouse.move(0,0)
        shot(page,"menu-dark",1440,980)
        page.evaluate("document.documentElement.dataset.theme='light'")
        print("PASS public menu search, combined category and dietary filters, reset, broken image, responsive states",flush=True)
        page.emulate_media(reduced_motion="no-preference")
        page.goto(root+"/item/bowl"+query)
        expect(page.get_by_role("heading",name="Garden bowl")).to_be_visible()
        assert_stable(page,".public-main")
        assert page.get_by_text("MENU ITEM",exact=True).count()==0
        page.get_by_role("button",name=re.compile("Add to order")).click()
        expect(page.get_by_role("alert")).to_contain_text('Please choose an option')
        page.get_by_role("button",name=re.compile("Large")).click()
        expect(page.get_by_role("button",name=re.compile("Large"))).to_have_attribute("aria-pressed","true")
        page.get_by_label("Notes for the kitchen").fill("Fixture no sauce")
        page.get_by_role("button",name="Increase quantity").click()
        expect(page.get_by_role("button",name=re.compile("Add to order"))).to_contain_text(re.compile(r"18[,\s]000"))
        shot(page,"item-mobile",390,844)
        page.get_by_role("button",name=re.compile("Add to order")).click()
        expect(page.locator(".cart-link")).to_contain_text("2")
        page.get_by_role("button",name="Add Spiced tea to cart").click()
        page.locator(".floating-cart").click()
        expect(page.get_by_role("heading",name="Review your cart")).to_be_visible()
        assert_stable(page,".public-main")
        expect(page.locator(".cart-line").filter(has_text="Garden bowl")).to_contain_text("Portion: Large")
        expect(page.locator(".cart-line").filter(has_text="Garden bowl")).to_contain_text("Fixture no sauce")
        expect(page.locator(".cart-total")).to_contain_text(re.compile(r"21[,\s]000"))
        shot(page,"cart-desktop",1440,980);shot(page,"cart-mobile",390,844)
        page.get_by_role("button",name="Decrease Spiced tea quantity").click()
        expect(page.locator(".cart-line")).to_have_count(1)
        expect(page.locator(".cart-total")).to_contain_text(re.compile(r"18[,\s]000"))
        page.locator(".public-cart-summary .checkout-button").click()
        expect(page.get_by_role("heading",name="How would you like to order?")).to_be_visible()
        assert_stable(page,".public-main")
        page.emulate_media(reduced_motion="reduce")
        expect(page.locator(".public-checkout-breakdown")).to_contain_text(re.compile(r"18[,\s]000"))
        shot(page,"checkout-mobile",390,844)
        place=page.get_by_role("button",name=re.compile("Place dine-in order"))
        place.click(); expect(page.locator(".form-error")).to_be_visible()
        assert len(order_requests)==1
        expect(page.locator(".public-checkout-breakdown")).to_contain_text("Garden bowl")
        place.click()
        expect(page.get_by_role("heading",name="Thanks, your order is in")).to_be_visible()
        assert len(order_requests)==2 and order_requests[0]==order_requests[1]
        request=order_requests[-1]
        assert request["restaurantSlug"]=="fixture-cafe" and request["qrToken"]=="fixture-qr"
        assert request["tableId"]=="fixture-table" and request["seatId"]=="fixture-seat"
        assert request["items"]==[dict(menuItemId="bowl",quantity=2,notes="Fixture no sauce",modifiers=[dict(groupName="Portion",optionName="Large",priceDelta=1500)])],request
        page.get_by_role("link",name="Track your order").click()
        expect(page.get_by_role("heading",name="Kitchen is preparing your order")).to_be_visible()
        expect(page.locator('[aria-current="step"]')).to_have_text("Preparing")
        assert status_requests[-1]["requested_order_id"]=="fixture-dine" and status_requests[-1]["requested_order_reference"]=="FP-FIXTURE-DINE"
        shot(page,"tracking-mobile",390,844)
        print("PASS UI-019 customer route stability, item deep link, required modifiers, quantity, cart reconciliation, rejected and successful fixture QR checkout, reference tracking",flush=True)
        page.goto(root+"?orderType=REMOTE")
        page.get_by_role("button",name="Add Spiced tea to cart").click();page.locator(".floating-cart").click()
        page.locator(".public-cart-summary .checkout-button").click()
        expect(page.get_by_role("button",name=re.compile("Remote order"))).to_have_attribute("aria-pressed","true")
        page.get_by_label("Name",exact=True).fill("Fixture Customer")
        page.get_by_label("Phone",exact=True).fill("0700000000")
        page.get_by_role("button",name=re.compile("Continue to payment")).click()
        expect(page.get_by_role("heading",name="Complete your payment")).to_be_visible()
        req=order_requests[-1]
        assert req["orderType"]=="REMOTE" and req["customerName"]=="Fixture Customer"
        assert not req.get("qrToken") and req["items"][0]["menuItemId"]=="tea"
        page.get_by_role("button",name=re.compile("Split the bill")).click()
        page.get_by_label("Mobile Money phone number").fill("0700000000")
        shot(page,"payment-mobile",390,844)
        page.locator("form.payment-checkout-box button[type=submit]").click()
        expect(page.get_by_text(re.compile("Share of.*confirmed"))).to_be_visible()
        assert payment_requests[-1]["splitAmount"]==1500
        page.get_by_role("button",name=re.compile("Pay full balance")).click()
        page.get_by_role("button",name=re.compile("Card Checkout")).click()
        page.locator("form.payment-checkout-box button[type=submit]").click()
        expect(page.get_by_role("heading",name="Payment confirmed")).to_be_visible()
        assert payment_requests[-1]["method"]=="CARD" and not payment_requests[-1].get("splitAmount")
        print("PASS synthetic remote checkout, partial and full payment payloads, confirmed response",flush=True)
        page.goto(root)
        page.get_by_role("button",name="Add Spiced tea to cart").click()
        page.locator(".floating-cart").click()
        expect(page.locator(".public-cart-summary .checkout-button")).to_be_visible()
        page.locator(".public-cart-summary .checkout-button").click()
        expect(page.get_by_role("button",name=re.compile("Place dine-in order"))).to_be_disabled()
        expect(page.get_by_text("Scan a valid table QR code before placing a dine-in order.")).to_be_visible()
        page.evaluate("history.pushState({}, '', '/r/other-cafe'); dispatchEvent(new PopStateEvent('popstate'))")
        expect(page.get_by_role("heading",name="Other cafe dish")).to_be_visible()
        expect(page.locator(".cart-link")).to_contain_text("0")
        expect(page.get_by_role("heading",name="Spiced tea")).to_have_count(0)
        page.goto(url+"/r/empty-cafe")
        expect(page.get_by_role("heading",name="Menu coming soon")).to_be_visible()
        page.goto(root+"/invalid-qr");expect(page.get_by_role("heading",name="Invalid QR code")).to_be_visible()
        page.goto(root+"/inactive-table");expect(page.get_by_role("heading",name="Table is not accepting orders")).to_be_visible()
        page.goto(root+"/not-taking-orders");expect(page.get_by_role("heading",name="Restaurant is not taking orders")).to_be_visible()
        page.goto(root+"/ordering-unavailable");expect(page.get_by_role("heading",name="Ordering unavailable")).to_be_visible()
        page.goto(root+"/order/fixture-dine/payment-failed?ref=FP-FIXTURE-DINE")
        expect(page.get_by_role("heading",name="Payment failed")).to_be_visible()
        page.evaluate("sessionStorage.clear()")
        page.goto(root+"/order/fixture-dine/tracking")
        expect(page.get_by_role("heading",name="Track your order")).to_be_visible()
        page.get_by_label("Order reference").fill("FP-FIXTURE-DINE")
        page.get_by_role("button",name="Check live status").click()
        expect(page.get_by_role("heading",name="Kitchen is preparing your order")).to_be_visible()
        assert len(order_requests)==3 and len(payment_requests)==2
        assert not unexpected,unexpected
        assert not errors,errors
        print("PASS QR required, tenant cart reset, empty menu, edge routes, payment failure screen, manual tracking reference; no real requests",flush=True)
    except Exception:
        print("UI-013 diagnostic:", page.url, page.locator("body").inner_text()[:2200], errors, unexpected, status_requests[-3:],flush=True)
        page.screenshot(path=out/"failed.png",animations="disabled",full_page=True)
        raise
    finally:
        browser.close()
