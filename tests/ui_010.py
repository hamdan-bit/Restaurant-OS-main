"""UI-010: platform roles and administrative actions with synthetic local fixtures only."""
import csv, json, os, re
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
from ui_015_fonts import assert_brand_fonts
from ui_016_glass import assert_glass
from workspace_mock import data, mock, user

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui010'
out.mkdir(exist_ok=True)
stamp='2026-12-16T12:00:00Z'
long_email='long.'+'contact.'*12+'person@example.invalid'
apps=[{'id':'app-'+str(i),'business_name':name,'owner_name':'Synthetic owner','contact_email':long_email if i==0 else 'fixture@example.invalid','public_slug':'fixture-'+str(i),'contact_phone':None,'address':'Fixture address','status':status,'created_at':stamp,'decision_reason':None}
      for i,(name,status) in enumerate([('Fixture Approval','PENDING_APPROVAL'),('Fixture Rejection','PENDING_APPROVAL'),('Fixture Information','MORE_INFORMATION_REQUIRED'),('Fixture Verification','PENDING_VERIFICATION'),('Fixture Reviewed','APPROVED')])]
tenants=[dict(data['restaurant'],id='tenant-1',name='Fixture Cafe',public_slug='fixture-cafe',status='ACTIVE',created_at=stamp,owner_user_id=user['id'],phone='0700000000'),dict(data['restaurant'],id='tenant-2',name='Fixture Bistro',public_slug='fixture-bistro',status='PENDING_SETUP',created_at=stamp,owner_user_id=user['id'])]
plans=[{'id':'plan-1','name':'Basic','description':'Fixture plan','monthly_price':50000,'annual_price':500000,'is_active':True},{'id':'plan-2','name':'Plus','description':'Fixture plan two','monthly_price':100000,'annual_price':1000000,'is_active':True}]
entitlements=[{'plan_id':'plan-1','feature_code':'digital_menu','enabled':True,'limit_value':4}]
subs=[{'id':'sub-1','restaurant_id':'tenant-1','plan_id':'plan-1','status':'ACTIVE','starts_at':stamp,'current_period_end':stamp},{'id':'sub-2','restaurant_id':'tenant-2','plan_id':'plan-2','status':'PAST_DUE','starts_at':stamp,'current_period_end':stamp},{'id':'sub-3','restaurant_id':'tenant-1','plan_id':'plan-2','status':'CANCELLED','starts_at':stamp,'current_period_end':stamp}]
invoices=[{'id':'inv-1','subscription_id':'sub-1','provider_reference':'SUB-UGX','amount':100000,'currency':'UGX','status':'PAID','created_at':stamp,'due_at':stamp,'paid_at':stamp},{'id':'inv-2','subscription_id':'sub-2','provider_reference':'SUB-USD','amount':20,'currency':'USD','status':'OPEN','created_at':stamp,'due_at':stamp,'paid_at':None}]
audit=[{'id':'audit-1','actor_user_id':user['id'],'action':'registration.approved','entity_type':'registration_application','created_at':stamp,'metadata':{'note':'Synthetic event'}}]
directory=[{'user_id':'fixture-admin','full_name':'Synthetic Administrator','email':long_email,'role':'SUPER_ADMIN','is_active':True,'created_at':stamp,'last_active_at':stamp}]
pos=[{'id':'pos-1','enabled':True,'status':'ERROR'}]
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-4/5'}
writes=[]; blocked=[]; errors=[]; directory_calls=[]
role='SUPER_ADMIN'
pos_fail=False
read_fail=False
def handler(r):
    u=urlparse(r.request.url); method=r.request.method; k=u.path.split('/')[-1]; q=parse_qs(u.query)
    if u.netloc==url.split('//')[1]: return r.continue_()
    if u.netloc!='127.0.0.1:54321': return r.abort()
    if method=='OPTIONS': return r.fulfill(headers=headers,body='')
    if method=='HEAD': return r.fulfill(headers=headers,body='')
    payload=json.loads(r.request.post_data) if r.request.post_data else {}
    if u.path.startswith('/rest/v1/rpc/'):
        if k=='is_platform_user':
            return r.fulfill(json=bool(role in ['SUPER_ADMIN','PLATFORM_ADMIN','SUPPORT_STAFF'] if not payload.get('required_role') else payload.get('required_role')=='PLATFORM_ADMIN' and role in ['SUPER_ADMIN','PLATFORM_ADMIN']),headers=headers)
        if k=='get_my_pending_manager_invitations':return r.fulfill(json=[],headers=headers)
        if k=='has_tenant_permission': return r.fulfill(json=True,headers=headers)
        if k in ['approve_registration_application','reject_registration_application','request_registration_information']:
            assert role in ['SUPER_ADMIN','PLATFORM_ADMIN']
            a=next(x for x in apps if x['id']==payload['application_id'])
            assert a['status'] in ['PENDING_APPROVAL','MORE_INFORMATION_REQUIRED'],payload
            writes.append((k,payload))
            if k=='approve_registration_application':
                assert payload['trial_days']==14 and payload['selected_plan_id']=='plan-1',payload
                a['status']='APPROVED';return r.fulfill(json='synthetic-created-tenant',headers=headers)
            assert payload['reason'].strip(),payload
            a['status']='REJECTED' if k.startswith('reject') else 'MORE_INFORMATION_REQUIRED'
            a['decision_reason']=payload['reason']
            return r.fulfill(status=204,body='',headers=headers)
        blocked.append((method,k));return r.abort()
    if u.path.startswith('/functions/v1/'):
        if k=='platform-admin-users':
            assert role=='SUPER_ADMIN',role
            directory_calls.append(payload['action'])
            if payload['action']=='list':return r.fulfill(json=directory,headers=headers)
            if payload['action']=='invite':
                assert payload['email']=='new@example.invalid' and payload['role']=='SUPPORT_STAFF',payload
                writes.append((k,payload))
                entry=dict(directory[0],user_id='fixture-new',full_name=payload['fullName'],email=payload['email'],role=payload['role'])
                directory.append(entry);return r.fulfill(json=entry,headers=headers)
        blocked.append((method,k));return r.abort()
    if u.path.startswith('/rest/v1/'):
        if method=='GET':
            if k=='platform_users':return r.fulfill(json=[{'role':role,'is_active':True}],headers=headers)
            if k=='pos_connections' and pos_fail:return r.fulfill(status=403,json={'message':'Fixture connector read unavailable'},headers=headers)
            if k=='restaurants' and read_fail:return r.fulfill(status=403,json={'message':'Fixture tenant read unavailable'},headers=headers)
            records={'registration_applications':apps,'restaurants':tenants,'subscription_plans':plans,'plan_entitlements':entitlements,'subscriptions':subs,'subscription_invoices':invoices,'audit_logs':audit,'pos_connections':pos,'payments':[]}
            if k in records:return r.fulfill(json=records[k],headers=headers)
        if k=='restaurants' and method=='PATCH':
            assert role in ['SUPER_ADMIN','PLATFORM_ADMIN']
            ident=q['id'][0].removeprefix('eq.')
            assert ident=='tenant-1' and payload['status']=='CLOSED',payload
            writes.append((k,payload));tenants[0].update(payload);return r.fulfill(json=tenants[0],headers=headers)
        if k=='audit_logs' and method=='POST':
            assert payload['action']=='tenant.status_updated' and payload['metadata']['status']=='CLOSED',payload
            writes.append((k,payload));return r.fulfill(status=201,body='',headers=headers)
        if k=='subscription_plans' and method=='PATCH':
            assert q['id'][0]=='eq.plan-1' and payload['monthly_price']==55000,payload
            writes.append((k,payload));plans[0].update(payload);return r.fulfill(json=plans[0],headers=headers)
        if k=='plan_entitlements' and method=='POST':
            assert isinstance(payload,list) and len(payload)==7,payload
            assert next(f for f in payload if f['feature_code']=='digital_menu')['limit_value']==4
            writes.append((k,payload));return r.fulfill(status=201,body='',headers=headers)
        if method!='GET':blocked.append((method,k));return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce',accept_downloads=True)
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    def button(name):return page.get_by_role('button',name=name,exact=True)
    def go(path,title):
        page.goto(url+path)
        expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
    def shot(name,width):
        page.set_viewport_size({'width':width,'height':844 if width<600 else 960})
        page.wait_for_timeout(250)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled')
    def stat(name,content):
        expect(page.locator('[data-platform-stat="'+name+'"]')).to_contain_text(content)
    def pick(label,value):
        page.get_by_role('combobox',name=re.compile('^'+label)).click()
        page.get_by_role('option',name=re.compile('^'+value)).click()
    def confirm(name):
        button(name).evaluate('(el)=>{el.click();el.click()}')
    def close_details():button('Close details').click()
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.get_by_role('heading',name='Platform overview',exact=True)).to_be_visible(timeout=15000)
    assert_brand_fonts(page, 'platform overview')
    assert_glass(page, "platform overview", '.fp-workspace', '[data-platform-stat]')
    stat('Pending approvals','4')
    stat('Estimated monthly plan value','150,000')
    expect(page.get_by_role('heading',name='Review queue')).to_be_visible()
    shot('overview-desktop',1440)
    shot('overview-mobile',390)
    go('/platform/registrations','Registration approvals')
    shot('registrations-mobile',390)
    button('Review Fixture Verification').click()
    expect(page.get_by_text('This status does not permit',exact=False)).to_be_visible()
    expect(button('Approve & create tenant')).to_have_count(0)
    close_details()
    button('Review Fixture Approval').click()
    expect(page.get_by_role('dialog',name='Fixture Approval')).to_contain_text(long_email)
    shot('application-drawer-mobile',390)
    expect(button('Reject application')).to_be_disabled()
    pick('Plan','Basic')
    page.get_by_label('Trial days').fill('366')
    expect(button('Approve & create tenant')).to_be_disabled()
    page.get_by_label('Trial days').fill('14')
    button('Approve & create tenant').click()
    expect(page.get_by_role('dialog',name='Approve & create tenant')).to_be_visible()
    button('Cancel').click()
    assert not writes,writes
    button('Approve & create tenant').click()
    confirm('Confirm decision')
    expect(page.get_by_role('dialog',name='Fixture Approval')).to_have_count(0)
    assert len(writes)==1,writes
    button('Review Fixture Rejection').click()
    page.get_by_label('Decision note').fill('Synthetic rejection reason')
    button('Reject application').click()
    confirm('Confirm decision')
    expect(page.get_by_role('dialog',name='Fixture Rejection')).to_have_count(0)
    button('Review Fixture Information').click()
    page.get_by_label('Decision note').fill('Synthetic information request')
    button('Request information').click()
    confirm('Confirm decision')
    expect(page.get_by_role('dialog',name='Fixture Information')).to_have_count(0)
    assert [k for k,_ in writes]==['approve_registration_application','reject_registration_application','request_registration_information'],writes
    shot('registrations-desktop',1440)

    go('/platform/tenants','Tenant accounts')
    expect(page.get_by_role('grid',name='Tenant accounts')).to_be_visible()
    shot('tenants-desktop',1440)
    shot('tenants-mobile',390)
    manage=button('Manage Fixture Cafe')
    manage.focus();page.keyboard.press('Enter')
    dialog=page.get_by_role('dialog',name='Fixture Cafe')
    expect(dialog).to_be_visible()
    shot('tenant-drawer-mobile',390)
    button('Close tenant').click()
    expect(page.get_by_role('dialog',name='Close tenant')).to_be_visible()
    button('Cancel').click()
    expect(dialog).to_be_visible()
    expect(button('Close tenant')).to_be_focused()
    close_details()
    expect(manage).to_be_focused()
    assert len(writes)==3,writes
    manage.click()
    button('Close tenant').click()
    confirm('Confirm status change')
    expect(dialog.get_by_text('Closed',exact=True)).to_be_visible()
    expect(button('Close tenant')).to_be_disabled()
    assert len(writes)==5,writes
    close_details()
    page.get_by_label('Search tenants').fill('Fixture Cafe')
    with page.expect_download() as event:button('Export CSV').click()
    with open(event.value.path(),newline='',encoding='utf-8') as f:rows=list(csv.reader(f))
    assert len(rows)==2 and rows[1][0]=='Fixture Cafe' and rows[1][4]=='CLOSED',rows
    page.evaluate("""() => { const original=window.open;window.open=(...args)=>{const popup=original.apply(window,args);if(popup)popup.print=()=>{};return popup} }""")
    with page.expect_popup() as popup_event:button('Export PDF').click()
    popup=popup_event.value
    expect(popup.get_by_role('heading',name='Tenant Accounts')).to_be_visible()
    expect(popup.get_by_text('Fixture Cafe',exact=True)).to_be_visible()
    popup.close()

    go('/platform/plans','Subscription plans')
    button('Annual').click()
    expect(page.get_by_text('UGX 500,000',exact=False)).to_be_visible()
    button('Edit plan').first.click()
    page.get_by_label('Monthly price (UGX)').fill('55000')
    button('Save plan').click()
    button('Cancel').click()
    assert len(writes)==5,writes
    button('Save plan').click()
    confirm('Confirm save')
    expect(page.get_by_role('dialog',name='Edit plan')).to_have_count(0)
    assert len(writes)==7,writes
    go('/platform/subscriptions','Subscriptions')
    expect(page.get_by_text('Past due',exact=True)).to_be_visible()
    expect(page.get_by_text('Cancelled',exact=True)).to_have_count(0)
    go('/platform/billing','Billing & revenue')
    stat('Estimated monthly plan value','155,000')
    stat('Verified collected revenue','Unavailable')
    stat('UGX recorded paid amount','100,000')
    stat('USD recorded pending amount','20')
    shot('billing-mobile',390)
    shot('billing-desktop',1440)
    go('/platform/support','Support')
    expect(page.get_by_text('Support ticket records are unavailable',exact=False)).to_be_visible()
    go('/platform/health','System health')
    expect(page.get_by_text('Reported errors',exact=True)).to_be_visible()
    expect(page.get_by_text('Not monitored',exact=True)).to_have_count(2)
    pos_fail=True
    button('Refresh').click()
    expect(page.get_by_text('Read unavailable',exact=True)).to_be_visible()
    pos_fail=False
    button('Refresh').click()
    expect(page.get_by_text('Reported errors',exact=True)).to_be_visible()
    go('/platform/audit','Audit log')
    shot('audit-mobile',390)
    button('View audit event audit-1').click()
    expect(page.get_by_role('dialog',name='Audit event')).to_contain_text('Synthetic event')
    close_details()

    go('/platform/users','Platform users')
    expect(button('Invite admin')).to_be_visible()
    expect(page.get_by_text(long_email,exact=True)).to_be_visible()
    shot('users-mobile',390)
    button('Invite admin').click()
    page.get_by_label('Full name').fill('Synthetic invitation')
    page.get_by_role('dialog',name='Invite an administrator').get_by_label('Email').fill('new@example.invalid')
    pick('Role','Support staff')
    expect(page.get_by_role('option',name='Super admin')).to_have_count(0)
    button('Send invitation').click()
    button('Cancel').click()
    assert len(writes)==7,writes
    button('Send invitation').click()
    confirm('Confirm invitation')
    expect(page.get_by_text('new@example.invalid',exact=True)).to_be_visible()
    assert len(writes)==8,writes
    # Incomplete role access cannot read the privileged directory or invite users.
    before=len(directory_calls)
    role='PLATFORM_ADMIN'
    button('Refresh').click()
    expect(page.get_by_text('Only Super Administrators can view',exact=False)).to_be_visible()
    expect(button('Invite admin')).to_have_count(0)
    expect(page.get_by_text(long_email,exact=True)).to_have_count(0)
    expect(page.get_by_text('new@example.invalid',exact=True)).to_have_count(0)
    assert len(directory_calls)==before
    go('/platform/users','Platform users')
    expect(page.get_by_text('Only Super Administrators can view',exact=False)).to_be_visible()
    expect(button('Invite admin')).to_have_count(0)
    assert len(directory_calls)==before
    go('/platform/tenants','Tenant accounts')
    button('Manage Fixture Cafe').click()
    read_fail=True
    close_details();button('Refresh').click()
    expect(page.get_by_text('Refresh failed. Showing previous data.',exact=False)).to_be_visible()
    button('Manage Fixture Cafe').click()
    expect(button('Activate')).to_be_disabled()
    close_details();read_fail=False
    role='SUPPORT_STAFF'
    page.goto(url+'/platform/tenants')
    page.wait_for_url('**/permission-denied')
    expect(page.get_by_role('heading',name='Tenant accounts')).to_have_count(0)
    assert len(writes)==8 and not blocked and not errors,(writes,blocked,errors)
    browser.close()
print('UI-010 VERIFIED: 10 platform routes, role restrictions, synthetic decisions, tenant closure/cancel/focus, plan save, mixed currency, print/CSV, invitations, health failures')
