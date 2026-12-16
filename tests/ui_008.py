"""UI-008: fixture-only service board, handoff, floor and notification acceptance."""
import datetime
import json
import os
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from workspace_mock import data, mock, user

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui008'
out.mkdir(exist_ok=True)
rid=data['restaurant']['id']
stamp=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(minutes=17)).isoformat()
notes='Long order instruction: '+('Keep the separately packed sauce labelled with this ticket. ' * 5)
item_notes='No salt; pack sauce separately.'
def order(i,status):
    return dict(data['order'], id='order-'+str(i), order_reference='FP-8'+str(i).zfill(3), status=status,
        created_at=stamp, total=16000, order_type='DINE_IN' if i%2==0 else 'REMOTE',
        table_id='table-1' if i%2==0 else None, seat_id='seat-1' if i%2==0 else None,
        customer_name=None, customer_phone=None, notes=notes if i==0 else None)
orders=[order(i,['ACCEPTED','PREPARING','READY'][i//10]) for i in range(30)]
orders.append(order(100,'RECEIVED'))
items=[{'id':'item-'+str(i),'order_id':'order-'+str(i),'item_name':'Grilled fixture meal','quantity':2,'unit_price':8000,'line_total':16000,
        'selected_modifiers':[{'groupName':'Sides','optionName':'Matooke'}, {'groupName':'Sauce','optionName':'Mild'}, None] if i==0 else [],'notes':item_notes if i==0 else None} for i in range(30)]
tables=[{'id':'table-1','name':'Patio','capacity':4,'is_active':True},{'id':'table-2','name':'Garden','capacity':2,'is_active':True},{'id':'table-3','name':'Private room','capacity':6,'is_active':False}]
seats=[{'id':'seat-1','table_id':'table-1','name':'Patio A','is_active':True},{'id':'seat-2','table_id':'table-1','name':'Patio B','is_active':True},{'id':'seat-3','table_id':'table-3','name':'Private A','is_active':False}]
payments=[{'id':'payment-20','order_id':'order-20','status':'CONFIRMED','amount':16000}]
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-30/31'}
writes=[]; blocked=[]; errors=[]
fail_read=False
permitted={'order-0':'PREPARING','order-10':'READY','order-20':'SERVED','order-21':'COLLECTED'}
def handler(r):
    u=urlparse(r.request.url); method=r.request.method; k=u.path.split('/')[-1]; q=parse_qs(u.query)
    if u.netloc=='127.0.0.1:54321':
        if method=='OPTIONS': return r.fulfill(headers=headers,body='')
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if method=='HEAD': return r.fulfill(headers=headers,body='')
            if k=='orders':
                if method=='GET':
                    if fail_read: return r.fulfill(status=400,json={'message':'Kitchen fixture read failed'},headers=headers)
                    return r.fulfill(json=orders,headers=headers)
                if method=='PATCH':
                    ident=q['id'][0].removeprefix('eq.'); payload=json.loads(r.request.post_data)
                    writes.append((ident,payload['status']))
                    if ident=='order-1': return r.fulfill(status=403,json={'message':'Kitchen fixture permission denied'},headers=headers)
                    assert permitted.get(ident)==payload['status'], (ident,payload)
                    row=next(x for x in orders if x['id']==ident)
                    row.update(payload)
                    return r.fulfill(json=row,headers=headers)
            if method=='GET':
                records={'order_items':items,'payments':[] if 'status' in q else payments,'restaurant_tables':tables,'seats':seats,'subscriptions':None}
                if k in records: return r.fulfill(json=records[k],headers=headers)
            else:
                blocked.append((method,k)); return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.clock.install()
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.add_init_script("""window.__chimes = 0;
    window.AudioContext = class {
      constructor() { window.__chimes++; this.currentTime = 0; this.destination = {}; }
      createOscillator() { return {frequency:{value:0}, connect(){}, start(){}, stop(){if(this.onended) this.onended();}}; }
      createGain() { return {connect(){}, gain:{setValueAtTime(){}, exponentialRampToValueAtTime(){}}}; }
      close() { return Promise.resolve(); }
    };""")
    def button(name): return page.get_by_role('button',name=name,exact=True)
    def ticket(i): return page.get_by_role('article',name='Ticket FP-8'+str(i).zfill(3))
    def go(path,title):
        page.goto(url+path)
        expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
    def shot(name,width=1440):
        page.set_viewport_size({'width':width,'height':844 if width<600 else 960})
        page.wait_for_timeout(200)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled',full_page=False)
    def refresh():
        button('Refresh').click()
        expect(button('Refresh')).to_be_enabled()
    def chimes(): return page.evaluate('window.__chimes')
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible()
    go('/manager/kitchen','Kitchen coordination')
    expect(page.locator('[data-ticket-id]')).to_have_count(30)
    assert len(set(page.locator('[data-ticket-id]').evaluate_all('(els)=>els.map(e=>e.dataset.ticketId)')))==30
    for stage in ['Accepted','Preparing','Ready']:
        expect(page.get_by_role('region',name=stage+' lane').locator('[data-ticket-id]')).to_have_count(10)
    expect(ticket(0)).to_contain_text('Sides: Matooke')
    expect(ticket(0)).to_contain_text('Sauce: Mild')
    expect(ticket(0)).to_contain_text(item_notes)
    expect(ticket(0)).to_contain_text(notes.strip())
    expect(ticket(0)).to_contain_text('Patio')
    timer=ticket(0).locator('[aria-label="Order age"]')
    expect(timer).to_contain_text('Age ')
    original_age=timer.inner_text()
    page.clock.fast_forward(61000)
    expect(timer).not_to_have_text(original_age)
    expect(ticket(0).get_by_role('button',name='Mark ready')).to_have_count(0)
    assert chimes()==0
    shot('kitchen-desktop')
    button('Full screen').focus()
    page.keyboard.press('Enter')
    dialog=page.get_by_role('dialog',name='Kitchen display')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('button',name='Exit full screen')).to_be_focused()
    expect(dialog.locator('[data-ticket-id]')).to_have_count(30)
    shot('kitchen-fullscreen')
    page.keyboard.press('Escape')
    expect(dialog).to_have_count(0)
    expect(button('Full screen')).to_be_focused()
    button('Full screen').click()
    expect(dialog).to_be_visible()
    button('Exit full screen').click()
    expect(dialog).to_have_count(0)
    shot('kitchen-tablet',768)
    shot('kitchen-mobile',390)
    button('Preparing (10)').click()
    expect(page.locator('[data-ticket-id]')).to_have_count(10)
    shot('kitchen-mobile-lane',390)
    page.get_by_label('Workspace appearance').select_option('dark')
    shot('kitchen-mobile-dark',390)
    page.get_by_label('Workspace appearance').select_option('light')
    button('All lanes (30)').click()
    page.set_viewport_size({'width':1440,'height':960})

    # Incoming batches are announced once, including if a row disappears and reappears.
    incoming=order(101,'RECEIVED')
    orders.append(incoming)
    refresh()
    expect(page.get_by_text('1 new incoming order received.',exact=True)).to_be_visible()
    assert chimes()==1,chimes()
    refresh()
    assert chimes()==1,chimes()
    orders.remove(incoming); refresh(); orders.append(incoming); refresh()
    assert chimes()==1,chimes()
    button('Kitchen chime on').click()
    orders.append(order(102,'RECEIVED')); refresh()
    assert chimes()==1,chimes()
    button('Kitchen chime muted').click()
    assert chimes()==2,chimes()
    refresh()
    assert chimes()==2,chimes()

    # Failures, offline and stale reads retain tickets and do not issue writes.
    before=page.locator('main time').first.get_attribute('datetime')
    fail_read=True; refresh()
    expect(page.get_by_text('Refresh failed. Showing previous data.',exact=False)).to_be_visible()
    expect(ticket(0).get_by_role('button',name='Start preparing')).to_be_disabled()
    assert page.locator('main time').first.get_attribute('datetime')==before
    assert not writes,writes
    page.evaluate("window.dispatchEvent(new Event('offline'))")
    expect(page.get_by_text('Browser offline')).to_be_visible()
    expect(ticket(0)).to_be_visible()
    shot('kitchen-stale')
    fail_read=False
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(button('Retry')).to_have_count(0)
    expect(ticket(0).get_by_role('button',name='Start preparing')).to_be_enabled()

    ticket(1).get_by_role('button',name='Start preparing').click()
    expect(page.get_by_role('alert').filter(has_text='Kitchen fixture permission denied')).to_be_visible()
    expect(page.get_by_role('region',name='Accepted lane').get_by_role('article',name='Ticket FP-8001')).to_be_visible()
    ticket(0).get_by_role('button',name='Start preparing').evaluate('(el)=>{el.click();el.click()}')
    expect(ticket(0).get_by_role('button',name='Mark ready')).to_be_visible()
    assert writes==[('order-1','PREPARING'),('order-0','PREPARING')],writes
    ticket(10).get_by_role('button',name='Mark ready').click()
    expect(ticket(10).get_by_role('button',name='Mark served')).to_be_visible()
    assert writes[-1]==('order-10','READY')

    go('/manager/ready','Ready to serve')
    expect(page.locator('[data-ticket-id]')).to_have_count(11)
    expect(ticket(20)).to_contain_text('Paid')
    expect(ticket(20).get_by_role('button',name='Record payment')).to_have_count(0)
    expect(ticket(21).get_by_role('button',name='Mark collected')).to_be_visible()
    expect(ticket(21).get_by_role('button',name='Record payment')).to_be_visible()
    # Open and cancel existing payment recording; never issue a payment write.
    ticket(21).get_by_role('button',name='Record payment').click()
    expect(button('Confirm payment')).to_be_visible()
    button('Cancel').click()
    expect(button('Confirm payment')).to_have_count(0)
    ticket(20).get_by_role('button',name='Mark served').click()
    expect(ticket(20)).to_have_count(0)
    ticket(21).get_by_role('button',name='Mark collected').click()
    expect(ticket(21)).to_have_count(0)
    assert writes==[('order-1','PREPARING'),('order-0','PREPARING'),('order-10','READY'),('order-20','SERVED'),('order-21','COLLECTED')],writes
    page.get_by_role('combobox',name='Order type').click()
    page.get_by_role('option',name='Remote',exact=True).click()
    expect(ticket(23)).to_be_visible()
    expect(ticket(22)).to_have_count(0)
    shot('ready-desktop')
    shot('ready-mobile',390)
    page.set_viewport_size({'width':1440,'height':960})
    go('/manager/tables','Table & seat monitor')
    patio=page.get_by_role('article',name='Table Patio')
    expect(patio).to_contain_text('Patio A - Active order')
    expect(patio.get_by_role('link',name='FP-8100')).to_be_visible()
    expect(page.get_by_role('article',name='Table Garden')).to_contain_text('No loaded active orders')
    expect(page.get_by_role('article',name='Table Private room')).to_contain_text('Inactive')
    page.get_by_role('searchbox',name='Search table or seat').fill('Patio B')
    expect(patio).to_be_visible()
    expect(page.get_by_role('article',name='Table Garden')).to_have_count(0)
    page.get_by_role('searchbox').fill('')
    shot('floor-desktop')
    page.get_by_label('Workspace appearance').select_option('dark')
    shot('floor-mobile-dark',390)
    assert not blocked,blocked
    assert not errors,errors
    print('PASS UI-008 30 simultaneous tickets, modifiers and notes, fullscreen keyboard exit and focus, responsive lanes, duplicate chime prevention, mute, denied and duplicate transitions, offline stale recovery, handoff types and payment modal, floor filtering')
    browser.close()
