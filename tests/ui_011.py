"""UI-011: isolated staff invitations, settings and profile UI; no live operations."""
import json, os, re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from workspace_mock import data, mock, user

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui011'
out.mkdir(exist_ok=True)
rid=data['restaurant']['id']
restaurant=dict(data['restaurant'],owner_user_id=user['id'],timezone='Africa/Kampala',phone=None,latitude=None,longitude=None,logo_url=None)
def invitation(i,name,email,preset,status,user_id=None):
    return dict(id=i,restaurant_id=rid,full_name=name,email=email,preset=preset,status=status,invited_user_id=user_id,invited_by=user['id'],created_at='2026-12-16T12:00:00Z',expires_at='2026-12-30T12:00:00Z')
invitations=[invitation('inv-1','Pending Manager','pending@example.invalid','FLOOR_MANAGER','PENDING'),invitation('inv-2','Accepted Manager','accepted@example.invalid','SENIOR_MANAGER','ACCEPTED','fixture-staff'),invitation('inv-3','Revoked Manager','revoked@example.invalid','SHIFT_LEAD','REVOKED')]
pos=dict(id='pos-1',restaurant_id=rid,provider='WEBHOOK',enabled=False,endpoint_url='https://fixture.example.invalid/orders',api_key=None,webhook_secret='fixture-only',external_store_id=None,config={},status='DISCONNECTED',last_synced_at=None,last_error=None)
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,PUT,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-2/3'}
writes=[]; errors=[]
def handler(r):
    u=urlparse(r.request.url); method=r.request.method; k=u.path.split('/')[-1]
    if u.netloc=='127.0.0.1:54321':
        if method in ['OPTIONS','HEAD']:return r.fulfill(headers=headers,body='')
        payload=json.loads(r.request.post_data) if r.request.post_data else {}
        if u.path.startswith('/rest/v1/rpc/'):
            if k=='update_manager_invitation':
                assert payload=={'invitation_id':'inv-1','manager_name':'Updated Manager','manager_preset':'SHIFT_LEAD'},payload
                invitations[0].update(full_name=payload['manager_name'],preset=payload['manager_preset'])
                writes.append(k);return r.fulfill(json=None,headers=headers)
            if k=='revoke_manager_invitation':
                assert payload=={'invitation_id':'inv-1'},payload
                invitations[0]['status']='REVOKED';writes.append(k);return r.fulfill(json=None,headers=headers)
            if k=='remove_manager_access':
                assert payload=={'target_user_id':'fixture-staff'},payload
                invitations[1]['status']='REVOKED';writes.append(k);return r.fulfill(json=None,headers=headers)
        if u.path.startswith('/functions/v1/'):
            if k=='manager-onboarding':
                assert payload=={'restaurantId':rid,'email':'new@example.invalid','fullName':'New Manager','preset':'FLOOR_MANAGER'},payload
                invitations.append(invitation('inv-4','New Manager','new@example.invalid','FLOOR_MANAGER','PENDING'))
                writes.append(k);return r.fulfill(json={'invitationId':'inv-4','userId':None,'status':'PENDING','emailSent':False,'existingUser':True,'invitePath':'/fixture-invite'},headers=headers)
            if k=='pos-sync':return r.fulfill(json={'ok':True,'note':'Synthetic connection test'},headers=headers)
            return r.abort()
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if method=='GET':
                records={'manager_invitations':invitations,'restaurants':[restaurant],'subscriptions':None,'pos_connections':[pos]}
                if k in records:return r.fulfill(json=records[k],headers=headers)
            if k=='restaurants' and method=='PATCH':
                assert payload['name']=='Updated fixture cafe' and payload['currency']=='UGX',payload
                restaurant.update(payload);writes.append('restaurant-settings');return r.fulfill(json=restaurant,headers=headers)
            if k=='pos_connections' and method=='POST':
                assert payload['restaurant_id']==rid and payload['provider']=='WEBHOOK' and payload['enabled']==False,payload
                assert payload['webhook_secret']=='fixture-only',payload
                pos.update(payload);writes.append('pos-settings');return r.fulfill(json=pos,headers=headers)
            if method not in ['GET']: return r.abort()
        if u.path=='/auth/v1/user' and method=='PUT':
            assert payload['data']['full_name']=='Updated Fixture Profile',payload
            user['user_metadata']['full_name']=payload['data']['full_name']
            writes.append('profile-name');return r.fulfill(json=user,headers=headers)
    return mock(r,url)
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda err:errors.append(str(err)))
    def button(name):return page.get_by_role('button',name=name,exact=True)
    def go(path,title):
        page.goto(url+path)
        expect(page.get_by_role('heading',name=title,exact=True)).to_be_visible()
    def shot(name,width):
        page.set_viewport_size({'width':width,'height':844 if width<600 else 960})
        page.wait_for_timeout(250)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled',full_page=False)
    def choose(container,label,value):
        container.get_by_role('combobox',name=re.compile('^'+label)).click()
        page.get_by_role('option',name=value,exact=True).click()
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible()
    go('/owner/staff','Staff invitations & access')
    expect(page.get_by_role('grid',name='Staff invitations')).to_be_visible()
    expect(button('Revoke invitation for Revoked Manager')).to_have_count(0)
    shot('staff-desktop',1440)
    page.get_by_label('Workspace appearance').select_option('dark')
    shot('staff-dark-desktop',1440)
    page.get_by_label('Workspace appearance').select_option('light')
    shot('staff-mobile',390)
    page.get_by_label('Search staff invitations').fill('no-match')
    expect(page.get_by_text('No matching records',exact=True)).to_be_visible()
    button('Clear filters').first.click()
    choose(page,'Invitation status','PENDING')
    expect(button('Edit invitation for Pending Manager')).to_be_visible()
    expect(button('Remove access for Accepted Manager')).to_have_count(0)
    button('Clear filters').first.click()
    button('Add staff').click()
    drawer=page.get_by_role('dialog',name='Add staff')
    expect(drawer).to_be_visible()
    drawer.get_by_label('Full name').fill('New Manager')
    drawer.get_by_label('Email').fill('bad-email')
    drawer.get_by_role('button',name='Send invitation').click()
    expect(drawer.get_by_text('Enter a valid email address.')).to_be_visible()
    drawer.get_by_label('Email').fill('PENDING@example.invalid')
    drawer.get_by_role('button',name='Send invitation').click()
    expect(drawer.get_by_text('A pending invitation already exists for this email.')).to_be_visible()
    drawer.get_by_role('combobox',name=re.compile('Permission preset')).click()
    assert page.get_by_role('option').all_text_contents()==['Floor manager','Shift lead','Senior manager']
    page.get_by_role('option',name='Floor manager').click()
    assert not writes,writes
    drawer.get_by_label('Email').fill('new@example.invalid')
    shot('invite-mobile',390)
    drawer.get_by_role('button',name='Send invitation').evaluate('(el)=>{el.click();el.click()}')
    expect(drawer).to_have_count(0)
    expect(page.get_by_text('Invitation created for new@example.invalid',exact=False)).to_be_visible()
    expect(button('Edit invitation for New Manager')).to_be_enabled()
    assert writes==['manager-onboarding'],writes
    button('Edit invitation for Pending Manager').click()
    drawer=page.get_by_role('dialog',name='Edit pending invitation')
    expect(drawer.get_by_label('Email')).to_be_disabled()
    drawer.get_by_label('Full name').fill('Updated Manager')
    choose(drawer,'Permission preset','Shift lead')
    drawer.get_by_role('button',name='Save invitation').click()
    expect(drawer).to_have_count(0)
    expect(button('Revoke invitation for Updated Manager')).to_be_enabled()
    button('Revoke invitation for Updated Manager').click()
    confirm=page.get_by_role('dialog',name='Revoke invitation?')
    confirm.get_by_role('button',name='Cancel').click()
    assert len(writes)==2,writes
    button('Revoke invitation for Updated Manager').click()
    confirm.get_by_role('button',name='Revoke invitation').click()
    expect(button('Revoke invitation for Updated Manager')).to_have_count(0)
    button('Remove access for Accepted Manager').click()
    confirm=page.get_by_role('dialog',name='Remove restaurant access?')
    confirm.get_by_role('button',name='Remove access').click()
    expect(button('Remove access for Accepted Manager')).to_have_count(0)
    assert writes==['manager-onboarding','update_manager_invitation','revoke_manager_invitation','remove_manager_access'],writes
    button('Help').click()
    help=page.get_by_role('dialog',name='Workspace help')
    help.get_by_label('Search help').fill('revoke')
    help.get_by_role('button',name='Can I edit or revoke an invitation?').click()
    expect(help.get_by_text('Open Staff & Managers and filter by Pending.',exact=False)).to_be_visible()
    shot('staff-help-article-mobile',390)
    help.get_by_label('Search help').fill('unmatched')
    expect(help.get_by_text('No matching help articles.')).to_be_visible()
    shot('staff-help-mobile',390)
    help.get_by_role('button',name='Close details').click()
    go('/owner/settings','Restaurant settings')
    expect(page.get_by_role('heading',name='Restaurant profile')).to_be_visible()
    expect(page.get_by_role('heading',name='POS Integration (Optional)')).to_be_visible()
    expect(page.get_by_label('Signing secret')).to_have_attribute('type','password')
    page.get_by_role('heading',name='Restaurant settings',exact=True).scroll_into_view_if_needed()
    shot('settings-profile-mobile',390)
    shot('settings-profile-desktop',1440)
    page.get_by_label('Restaurant name').fill('Updated fixture cafe')
    button('Save settings').click()
    expect(page.get_by_text('Restaurant settings saved.')).to_be_visible()
    expect(button('Save POS settings')).to_be_enabled()
    button('Save POS settings').click()
    expect(page.get_by_text('POS integration settings saved.')).to_be_visible()
    shot('settings-pos-desktop',1440)
    page.get_by_role('heading',name='POS Integration (Optional)').scroll_into_view_if_needed()
    shot('settings-pos-mobile',390)
    go('/manager/account','Manager account')
    expect(page.get_by_text(user['email'],exact=True).last).to_be_visible()
    page.get_by_label('Full name').fill('Updated Fixture Profile')
    button('Save name').click()
    expect(page.get_by_text('Profile name updated.')).to_be_visible()
    shot('manager-profile-desktop',1440)
    shot('manager-profile-mobile',390)
    page.get_by_role('heading',name='Account details').scroll_into_view_if_needed()
    shot('manager-account-details-mobile',390)
    assert writes[-3:]==['restaurant-settings','pos-settings','profile-name'],writes
    assert not errors,errors
    browser.close()
print('UI-011 staff, validation, preset restrictions, invitations, removal confirmations, help, settings and account accepted.')
