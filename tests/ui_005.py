"""Fixture-only owner dashboard. All off-origin traffic is aborted by workspace_mock."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
from ui_015_fonts import assert_brand_fonts
from ui_016_glass import assert_glass
from workspace_mock import mock, data, user
import os

url = 'http://127.0.0.1:5175'
out = Path(os.getenv('TMPDIR', '/tmp')) / 'ui005'
out.mkdir(exist_ok=True)
local_today = datetime.now(timezone.utc).astimezone(ZoneInfo('Africa/Kampala')).date()
rows = []
for i in range(50):
    day = local_today - timedelta(days=i // 25)
    rows.append(dict(data['order'], id=f'sample-{i}', order_reference=f'FP-{i:03}',
                     created_at=f'{day}T09:00:00Z', total=1000, table_id='table-1',
                     status='CANCELLED' if i in (24,49) else 'SERVED'))
items = [dict(order_id=r['id'], menu_item_id='missing' if i==1 else 'tea', item_name='Retired item' if i==1 else 'Spiced tea', quantity=2, line_total=1000) for i,r in enumerate(rows)]
payments = [dict(order_id=r['id'], method='CASH', status='CONFIRMED') for r in rows] + [dict(order_id=rows[0]['id'], method='CARD', status='CONFIRMED')]
headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,OPTIONS,POST','Access-Control-Expose-Headers':'Content-Range'}
writes = []

def respond(route, records):
    return route.fulfill(json=records, headers=dict(headers, **{'Content-Range': f'0-{len(records)-1}/{len(records)}' if records else '*/0'}))

def handler(route):
    u=urlparse(route.request.url)
    if u.netloc=='127.0.0.1:54321':
        name=u.path.split('/')[-1]; query=parse_qs(u.query)
        if route.request.method=='OPTIONS': return route.fulfill(headers=headers,body='')
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if route.request.method=='HEAD': return route.fulfill(headers=dict(headers, **{'Content-Range':'*/0'}),body='')
            if route.request.method!='GET': writes.append(route.request.method); return route.abort()
            if name=='restaurants': return respond(route,[dict(data['restaurant'], owner_user_id=user['id'], timezone='Africa/Kampala')])
            if name=='orders': return respond(route,rows)
            if name=='order_items': return respond(route,items)
            if name=='menu_items': return respond(route,[dict(id='tea',category_id='drinks',name='Spiced tea',is_published=True,is_available=True)])
            if name=='menu_categories': return respond(route,[dict(id='drinks',name='Drinks')])
            if name=='payments': return respond(route,[] if query.get('select')==['id'] else payments)
            if name=='restaurant_tables': return respond(route,[dict(id='table-1'),dict(id='table-2')])
            if name=='seats': return respond(route,[dict(id='seat-1')])
    return mock(route,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws: None)
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.locator('button.login-submit').click()
    expect(page.get_by_role('heading',name='Restaurant overview')).to_be_visible()
    expect(page.get_by_text('Sample overview · 50 loaded orders')).to_be_visible()
    assert_brand_fonts(page, 'owner dashboard')
    assert_glass(page, "owner dashboard", '.fp-workspace', '.owner-ui005-metric')
    assert 'Values are not complete restaurant totals.' not in page.locator('body').inner_text()
    line=page.locator('.owner-line-chart svg').first
    try:
        expect(line).to_be_visible(timeout=15000)
    except AssertionError:
        print('Chart layout diagnostics:', page.locator('.owner-line-chart').evaluate('''el => [...el.querySelectorAll('svg')].map(svg => { let path=[]; for(let n=svg;n&&path.length<7;n=n.parentElement){const r=n.getBoundingClientRect(),s=getComputedStyle(n); path.push({tag:n.tagName,cls:n.getAttribute('class'),width:r.width,height:r.height,display:s.display,visibility:s.visibility,position:s.position,opacity:s.opacity});} return path; })'''))
        print('Browser errors:', errors)
        page.screenshot(path=out/'owner-layout-diagnostic.png', full_page=True, animations='disabled')
        raise
    expect(page.locator('.owner-bar-chart svg').first).to_be_visible()
    expect(page.locator('.owner-donut-chart svg').first).to_be_visible()
    expect(page.get_by_role('heading',name='Customer distribution by region').locator('..').get_by_text('Unavailable',exact=True)).to_be_visible()
    expect(page.get_by_text('Live occupancy unavailable',exact=False)).to_be_visible()
    payment_panel=page.get_by_role('heading',name='Orders by payment method').locator('..')
    expect(payment_panel.get_by_label('Payment method distribution').get_by_text('Multiple methods',exact=True)).to_be_visible()
    chart_panel=page.get_by_role('heading',name='Order value by business day').locator('..')
    summary=chart_panel.locator('summary')
    summary.focus(); page.keyboard.press('Enter')
    expect(chart_panel.get_by_role('table')).to_be_visible()
    expect(chart_panel.get_by_role('cell',name='25').first).to_be_visible()
    summary.focus(); page.keyboard.press('Enter')
    for width in [1440,768,390]:
        page.set_viewport_size({'width':width,'height':960 if width>400 else 844})
        expect(line).to_be_visible()
        page.wait_for_timeout(250)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'Horizontal overflow at {width}'
        page.screenshot(path=out/f'owner-{width}.png',full_page=True,animations='disabled')
    page.get_by_role('button',name='Today',exact=True).click()
    expect(page.get_by_role('heading',name='Orders in range').locator('../..').get_by_text('25',exact=True)).to_be_visible()
    empty=(local_today-timedelta(days=60)).isoformat()
    page.get_by_label('Start date').fill(empty); page.get_by_label('End date').fill(empty)
    page.get_by_role('button',name='Apply',exact=True).click()
    for title in ['Order value by business day','Menu category line value','Orders by payment method']:
        panel=page.get_by_role('heading',name=title,exact=True).locator('..')
        expect(panel.get_by_text('No data',exact=True)).to_be_visible()
        expect(panel.locator('p')).to_have_count(0)
    expect(page.get_by_text('No orders',exact=True)).to_be_visible()
    assert not writes, writes
    assert not errors, errors
    browser.close()
    print('PASS owner sample scope, charts, split payment grouping, keyboard table, date filters, 1440/768/390 layout, no writes, unavailable occupancy and region')
