"""UI-007 isolated manager service acceptance. All REST fixtures and writes are synthetic."""
import datetime
import json
import os
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from ui_015_fonts import assert_brand_fonts
from ui_016_glass import assert_glass
from workspace_mock import data, mock, user

url = 'http://127.0.0.1:5175'
out = Path(os.getenv('TMPDIR', '/tmp')) / 'ui007'
out.mkdir(exist_ok=True)
rid = data['restaurant']['id']
stamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
states = ['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED']
orders = [dict(data['order'], id=f'order-{i}', order_reference=f'FP-700{i}',
               status=status, created_at=stamp, total=10000*(i+1),
               customer_name='Taylor Fixture' if i in (0,4,5) else None,
               customer_phone='0700000001' if i in (0,4,5) else None,
               order_type='REMOTE' if i == 3 else 'DINE_IN', table_id='table-1' if i != 3 else None,
               seat_id='seat-1' if i != 3 else None) for i,status in enumerate(states)]
items = [dict(id='item-1', order_id='order-0', item_name='Fixture meal', quantity=2,
              unit_price=5000, line_total=10000)]
payments = [dict(id='pay-1', order_id='order-4', status='CONFIRMED', amount=50000)]
headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*',
           'Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS,HEAD',
           'Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-5/6'}
writes=[]
errors=[]
blocked=[]
fail_read=False

def handler(r):
    u=urlparse(r.request.url)
    method=r.request.method
    k=u.path.split('/')[-1]
    q=parse_qs(u.query)
    if u.netloc=='127.0.0.1:54321':
        if method=='OPTIONS': return r.fulfill(headers=headers,body='')
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if method=='HEAD': return r.fulfill(headers=headers,body='')
            if k=='orders':
                if method=='GET':
                    if fail_read: return r.fulfill(status=400,json={'message':'Fixture read failed'},headers=headers)
                    return r.fulfill(json=orders,headers=headers)
                if method=='PATCH':
                    ident=q['id'][0].removeprefix('eq.')
                    payload=json.loads(r.request.post_data)
                    writes.append((ident,payload['status']))
                    if ident=='order-0':
                        return r.fulfill(status=403,json={'message':'Fixture permission denied'},headers=headers)
                    assert ident=='order-1' and payload['status']=='PREPARING'
                    row=next(x for x in orders if x['id']==ident)
                    row.update(payload)
                    return r.fulfill(json=row,headers=headers)
            if method=='GET':
                records={'order_items':items,'payments':[] if 'status' in q else payments,
                         'restaurant_tables':[{'id':'table-1','name':'Patio','is_active':True}],
                         'seats':[{'id':'seat-1','name':'Seat A','is_active':True}],
                         'subscriptions':None}
                if k in records: return r.fulfill(json=records[k],headers=headers)
            else:
                blocked.append((method,k))
                return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda err:errors.append(str(err)))
    def button(name): return page.get_by_role('button',name=name,exact=True)
    def go(path,title):
        page.goto(url+path)
        expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
    def shot(name,width=1440):
        page.set_viewport_size({'width':width,'height':844 if width<500 else 960})
        page.wait_for_timeout(300)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled',full_page=True)
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible()
    go('/manager','Operations overview')
    assert_brand_fonts(page, 'manager overview')
    assert_glass(page, "manager overview", '.fp-workspace', '.fp-glass-metric')
    expect(page.locator('[data-order-id=order-0]')).to_have_count(1)
    expect(page.locator('[data-order-id]')).to_have_count(4)
    expect(page.get_by_role('region',name='Incoming orders').locator('[data-order-id]')).to_have_count(1)
    expect(page.get_by_role('region',name='In-progress orders').locator('[data-order-id]')).to_have_count(3)
    expect(page.get_by_text('Active orders (incl. incoming)',exact=True).locator('..')).to_contain_text('4')
    expect(page.get_by_text('Completed order value (not payment receipts)',exact=True).locator('..')).to_contain_text('50,000')
    shot('overview-desktop')
    shot('overview-mobile',390)
    page.set_viewport_size({'width':1440,'height':960})
    go('/manager/orders/incoming','Incoming orders')
    assert page.locator('.manager-eyebrow').count()==0
    ticket=page.get_by_role('article',name='Order FP-7000')
    expect(ticket).to_contain_text('Patio')
    expect(ticket).to_contain_text('2 items')
    expect(ticket).to_contain_text('10,000')
    expect(ticket.get_by_role('button',name='Start preparing')).to_have_count(0)
    search=page.get_by_role('searchbox')
    search.fill('no-match')
    expect(page.get_by_text('No matching orders',exact=True)).to_be_visible()
    search.fill('Patio')
    expect(ticket).to_be_visible()
    mock_fail=button('Accept')
    mock_fail.click()
    expect(page.get_by_role('alert').filter(has_text='Fixture permission denied')).to_be_visible()
    expect(ticket).to_be_visible()
    assert writes==[('order-0','ACCEPTED')],writes
    shot('incoming-mobile',390)
    page.set_viewport_size({'width':1440,'height':960})
    go('/manager/orders/active','Active orders')
    expect(page.get_by_role('article')).to_have_count(3)
    expect(page.get_by_role('article',name='Order FP-7000')).to_have_count(0)
    accepted=page.get_by_role('article',name='Order FP-7001')
    ready=page.get_by_role('article',name='Order FP-7003')
    expect(ready.get_by_role('button',name='Mark collected')).to_be_visible()
    expect(ready.get_by_role('button',name='Cancel')).to_have_count(0)
    accepted.get_by_role('button',name='Start preparing').evaluate('(el) => {el.click();el.click()}')
    expect(accepted.get_by_role('button',name='Mark ready')).to_be_visible()
    assert writes==[('order-0','ACCEPTED'),('order-1','PREPARING')],writes
    fail_read=True
    stamp_before=page.locator('main time').first.get_attribute('datetime')
    page.get_by_role('searchbox').fill('FP-7001')
    button('Refresh').click()
    expect(page.get_by_text('Refresh failed. Showing previous data.',exact=False)).to_be_visible()
    expect(accepted).to_be_visible()
    assert page.locator('main time').first.get_attribute('datetime')==stamp_before
    fail_read=False
    button('Retry').click()
    expect(button('Retry')).to_have_count(0)
    expect(page.get_by_role('searchbox')).to_have_value('FP-7001')
    page.get_by_role('searchbox').fill('')
    shot('active-desktop')
    shot('active-mobile',390)
    page.set_viewport_size({'width':1440,'height':960})
    go('/manager/orders/history','Order history')
    expect(button('View FP-7004')).to_be_visible()
    page.get_by_role('combobox',name='Payment').click()
    page.get_by_role('option',name='Paid',exact=True).click()
    expect(button('View FP-7004')).to_be_visible()
    expect(button('View FP-7005')).to_have_count(0)
    button('View FP-7004').click()
    expect(page.get_by_role('dialog',name='Order summary')).to_be_visible()
    page.keyboard.press('Escape')
    shot('history-desktop')
    shot('history-mobile',390)
    page.set_viewport_size({'width':1440,'height':960})
    go('/manager/customers','Customer lookup')
    expect(button('View customer Taylor Fixture')).to_be_visible()
    page.get_by_role('searchbox').fill('0700000001')
    button('View customer Taylor Fixture').click()
    dialog=page.get_by_role('dialog',name='Customer summary')
    expect(dialog).to_contain_text('3 loaded orders')
    expect(dialog).to_contain_text('60,000')
    expect(dialog.get_by_role('link',name='Open latest order')).to_be_visible()
    page.keyboard.press('Escape')
    shot('customer-desktop')
    page.get_by_label('Workspace appearance').select_option('dark')
    shot('customer-mobile-dark',390)
    assert not blocked,blocked
    assert not errors,errors
    print('PASS UI-007 disjoint lanes, original totals, scoped search, permitted/denied and duplicate status actions, stale read, payment filter, detail and customer grouping, responsive light/dark')
    browser.close()
