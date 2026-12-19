"""UI-009 acceptance with synthetic local reads/writes only."""
import csv, json, os, re
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from workspace_mock import data, mock, user

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui009'
out.mkdir(exist_ok=True)
rid=data['restaurant']['id']
d1='2026-12-15T12:00:00Z'
d2='2026-12-16T12:00:00Z'
orders=[dict(data['order'],id='order-'+str(i),order_reference='FP-900'+str(i),status=status,total=total,subtotal=total,created_at=d1 if i==0 else d2,customer_name='=1+1' if i==0 else 'Fixture Customer') for i,(status,total) in enumerate([('SERVED',10000),('COLLECTED',20000),('READY',3000),('ACCEPTED',1000),('CANCELLED',500),('REJECTED',500)])]
def payment(i,oid,amount,status,stamp=d1):
    return {'id':'payment-'+str(i),'restaurant_id':rid,'order_id':'order-'+str(oid),'amount':amount,'status':status,'method':'CASH','provider_reference':'PAY-'+str(i),'created_at':stamp,'confirmed_at':stamp if status=='CONFIRMED' else None}
payments=[payment(1,0,2000,'CONFIRMED'),payment(2,0,3000,'CONFIRMED'),payment(3,1,20000,'CONFIRMED',d2),payment(4,2,400,'PENDING',d2),payment(5,2,100,'FAILED',d2)]
items=[{'id':'item-1','order_id':'order-0','item_name':'Fixture grilled meal','quantity':2,'unit_price':5000,'line_total':10000,'created_at':d1}]
subscription={'id':'sub-1','plan_id':'plan-1','status':'ACTIVE','current_period_end':d2}
plans=[{'id':'plan-1','name':'Basic','monthly_price':50000,'annual_price':500000,'description':'Fixture basic'},{'id':'plan-2','name':'Plus','monthly_price':100000,'annual_price':1000000,'description':'Fixture plus'}]
invoices=[{'id':'inv-1','subscription_id':'sub-1','provider_reference':'SUB-UGX','amount':100000,'currency':'UGX','status':'PAID','created_at':d1,'due_at':d2,'paid_at':d1},{'id':'inv-2','subscription_id':'sub-1','provider_reference':'SUB-USD','amount':20,'currency':'USD','status':'OPEN','created_at':d2,'due_at':d2,'paid_at':None}]
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-5/6'}
writes=[]; blocked=[]; errors=[]
invoice_fail=False
read_fail=False
def handler(r):
    u=urlparse(r.request.url); method=r.request.method; k=u.path.split('/')[-1]; q=parse_qs(u.query)
    if u.netloc=='127.0.0.1:54321':
        if method=='OPTIONS': return r.fulfill(headers=headers,body='')
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if method=='HEAD': return r.fulfill(headers=headers,body='')
            if method=='GET':
                if k=='orders' and read_fail: return r.fulfill(status=403,json={'message':'Finance fixture read failed'},headers=headers)
                if k=='subscription_invoices' and invoice_fail: return r.fulfill(status=403,json={'message':'Invoice fixture read failed'},headers=headers)
                records={'orders':orders,'payments':[] if 'status' in q else payments,'order_items':items,'subscriptions':[subscription],'subscription_plans':plans,'plan_entitlements':[],'subscription_invoices':invoices}
                if k in records: return r.fulfill(json=records[k],headers=headers)
            elif k=='payments' and method=='POST':
                payload=json.loads(r.request.post_data)
                writes.append(payload)
                assert payload['restaurant_id']==rid and payload['order_id']=='order-2' and payload['amount']==3000 and payload['status']=='CONFIRMED' and payload['method']=='CASH',payload
                row=dict(payload,id='payment-new',created_at=d2)
                payments.append(row)
                return r.fulfill(json=row,headers=headers)
            else:
                blocked.append((method,k)); return r.abort()
        if u.path.startswith('/functions/v1/'):
            if k=='pos-sync': return r.fulfill(json={'ok':True,'skipped':True},headers=headers)
            blocked.append((method,k)); return r.abort()
        if k=='change_owner_subscription_plan':
            blocked.append((method,k)); return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce',accept_downloads=True)
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    def button(name): return page.get_by_role('button',name=name,exact=True)
    def go(path,title):
        page.goto(url+path)
        expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
    def stat(name,text):
        expect(page.locator('[data-finance-stat="'+name+'"]')).to_contain_text(text)
    def shot(name,width):
        page.set_viewport_size({'width':width,'height':844 if width<600 else 960})
        page.wait_for_timeout(250)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled')
    def single_border(field):
        field.focus()
        expect(field).to_be_focused()
        state=field.evaluate("""e=>{
            const root=e.closest('.MuiOutlinedInput-root')
            const line=root.querySelector('.MuiOutlinedInput-notchedOutline')
            const clean=n=>getComputedStyle(n).outlineStyle==='none' && getComputedStyle(n).boxShadow==='none'
            return [clean(e),clean(root),getComputedStyle(line).borderTopWidth,getComputedStyle(line).borderTopStyle]
        }""")
        assert state==[True,True,'2px','solid'],state
    def choice(label,value):
        page.get_by_role('combobox',name=re.compile('^'+label)).click()
        page.get_by_role('option',name=value,exact=True).click()
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible()
    go('/owner/payments','Payments')
    stat('Loaded confirmed amount','25,000')
    expect(page.get_by_text('1 partially covered, 0 over-recorded orders',exact=False)).to_be_visible()
    expect(page.get_by_role('grid')).to_be_visible()
    single_border(page.get_by_label('Search order or payment reference'))
    shot('payments-desktop',1440)
    single_border(page.get_by_role('combobox',name=re.compile('^Payment status')))
    single_border(page.get_by_label('From (UTC)'))
    shot('payments-mobile',390)
    single_border(page.get_by_label('Search order or payment reference'))
    single_border(page.get_by_label('To (UTC)'))
    print('PASS UI-022 single focus border on search, date and status filters',flush=True)
    page.get_by_label('Search order or payment reference').fill('PAY-1')
    button('View payment').click()
    drawer=page.get_by_role('dialog',name='Payment record')
    expect(drawer).to_contain_text('Partial')
    expect(drawer).to_contain_text('5,000')
    expect(drawer).to_contain_text('Item-level records are not loaded')
    button('Close details').click()
    page.get_by_label('Search order or payment reference').fill('')
    choice('Payment status','Pending')
    expect(button('View payment')).to_have_count(1)
    choice('Payment status','All statuses')
    page.get_by_role('combobox',name=re.compile('^Order')).click()
    expect(page.get_by_role('option',name=re.compile('FP-9000'))).to_have_count(0)
    page.get_by_role('option',name=re.compile('FP-9002')).click()
    button('Record payment').evaluate('(el)=>{el.click();el.click()}')
    expect(page.get_by_text('Payment recorded.',exact=True)).to_be_visible()
    stat('Loaded confirmed amount','28,000')
    assert len(writes)==1,writes
    page.get_by_role('combobox',name=re.compile('^Order')).click()
    page.get_by_role('option',name=re.compile('FP-9003')).click()
    read_fail=True
    button('Refresh').click()
    expect(page.get_by_text('Refresh failed. Showing previous data.',exact=False)).to_be_visible()
    expect(button('Record payment')).to_be_disabled()
    read_fail=False
    button('Retry').click()
    expect(button('Record payment')).to_be_enabled()
    go('/owner/reports','Sales reports')
    stat('Completed order value','30,000')
    page.get_by_label('From (UTC)').fill('2026-12-15')
    page.get_by_label('To (UTC)').fill('2026-12-15')
    stat('Completed order value','10,000')
    with page.expect_download() as event:
        button('Download CSV (1 period orders)').click()
    with open(event.value.path(),newline='',encoding='utf-8') as f:
        rows=list(csv.reader(f))
    assert len(rows)==2 and rows[1][0]=='FP-9000' and rows[1][3]=="'=1+1",rows
    button('View order').click()
    expect(page.get_by_role('dialog',name='Order and payment details')).to_contain_text('Partial')
    button('Close details').click()
    button('All loaded records').click()
    shot('reports-mobile',390)
    shot('reports-desktop',1440)
    go('/owner/billing','Subscription and billing')
    stat('UGX recorded invoice amount','100,000')
    stat('USD recorded invoice amount','20')
    shot('billing-desktop',1440)
    shot('billing-mobile',390)
    choice('Currency','USD')
    expect(button('View invoice')).to_have_count(1)
    button('View invoice').click()
    expect(page.get_by_role('dialog',name='Subscription invoice record')).to_contain_text('SUB-USD')
    button('Close details').click()
    button('Switch to plan').click()
    expect(page.get_by_role('dialog',name='Confirm subscription plan change')).to_contain_text('without verifying provider settlement')
    button('Cancel').click()
    assert len(writes)==1 and not blocked
    invoice_fail=True
    button('Refresh billing').click()
    expect(page.get_by_text('Subscription invoices unavailable:',exact=False)).to_be_visible()
    expect(page.get_by_role('heading',name='FairPrice subscription invoices')).to_have_count(0)
    invoice_fail=False
    button('Retry invoices').click()
    expect(page.get_by_role('heading',name='FairPrice subscription invoices')).to_be_visible()
    go('/manager/payments','Payment recording')
    stat('Loaded confirmed amount','28,000')
    page.get_by_label('Search order or payment reference').fill('PAY-1')
    button('View payment').click()
    expect(page.get_by_role('dialog',name='Payment record')).to_contain_text('Fixture grilled meal')
    button('Close details').click()
    shot('manager-payments-mobile',390)
    assert not blocked,blocked
    assert not errors,errors
    browser.close()
print('UI-009 VERIFIED: loaded finance totals, payment recording, partial coverage, period CSV, invoice currency, stale reads, mobile drawers')
