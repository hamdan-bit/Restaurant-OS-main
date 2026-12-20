"""UI-014: isolated public landing, registration and application status acceptance."""
import json, os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from ui_015_fonts import assert_brand_fonts
from ui_016_glass import assert_glass
from workspace_mock import mock, user

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui014'
out.mkdir(exist_ok=True)
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS,HEAD','Access-Control-Expose-Headers':'Content-Range','Content-Range':'0-0/1'}
applications=[]
creates=[]
submits=[]
attempts=[]
errors=[]
external=[]
reject_create=True
fail_status=False
base_application=dict(id='fixture-app', applicant_user_id=user['id'], status='PENDING_VERIFICATION', business_name='Fixture Bistro', owner_name='Fixture Owner', public_slug='fixture-bistro', contact_email=user['email'], contact_phone='0700000000', address='Fixture Avenue', latitude=0.3476, longitude=32.5825, created_at='2026-12-16T10:00:00Z', updated_at='2026-12-16T12:00:00Z', reviewed_at=None, reviewed_by=None, decision_reason=None)

def handler(r):
    global reject_create
    u=urlparse(r.request.url)
    method=r.request.method
    k=u.path.split('/')[-1]
    if u.netloc==url.split('//')[1]:
        return r.continue_()
    if u.netloc!='127.0.0.1:54321':
        external.append(u.hostname)
        return r.abort()
    if method=='OPTIONS':return r.fulfill(headers=headers,body='')
    if k=='restaurants' and method=='GET':
        return r.fulfill(json=[],headers=headers)
    if k=='registration_applications' and method=='GET':
        if fail_status:return r.fulfill(status=400,json={'message':'Fixture status unavailable'},headers=headers)
        return r.fulfill(json=applications,headers=headers)
    if u.path.startswith('/rest/v1/rpc/'):
        payload=json.loads(r.request.post_data or '{}')
        if k=='is_platform_user':
            return r.fulfill(json=False,headers=headers)
        if k=='get_my_pending_manager_invitations':
            return r.fulfill(json=[],headers=headers)
        if k=='create_registration_application':
            attempts.append(k)
            expected={f:base_application[f] for f in ['business_name','public_slug','owner_name','contact_email','contact_phone','address','latitude','longitude']}
            assert payload==expected,(payload,expected)
            if reject_create:
                reject_create=False
                return r.fulfill(status=409,json={'message':'Fixture application conflict'},headers=headers)
            creates.append(payload)
            applications[:] = [dict(base_application)]
            return r.fulfill(json='fixture-app',headers=headers)
        if k=='submit_registration_application':
            assert payload=={'application_id':'fixture-app'},payload
            submits.append(payload)
            applications[0]['status']='PENDING_APPROVAL'
            return r.fulfill(json=None,headers=headers)
        if k=='has_tenant_permission':
            return r.fulfill(json=False,headers=headers)
        attempts.append('unexpected:'+k)
        return r.abort()
    if method not in ('GET','HEAD') and u.path!='/auth/v1/token':
        attempts.append('unexpected:'+u.path)
        return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.route('**/*',handler)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    def shot(name,width,height=960):
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_timeout(150)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(name,page.evaluate('document.documentElement.scrollWidth'))
        page.screenshot(path=out/(name+'.png'),animations='disabled')
    def auth_layout(name):
        backdrop=page.locator('.auth-video-backdrop')
        form=page.locator('main > :is(.login-surface,.signup-card)')
        expect(form).to_be_visible()
        expect(backdrop).to_be_visible()
        slides=backdrop.locator('.auth-backdrop-slide')
        expect(slides).to_have_count(3)
        assert slides.evaluate_all("""async els => Promise.all(els.map(async el => {
            const img = new Image()
            img.src = getComputedStyle(el).backgroundImage.slice(5,-2)
            await img.decode()
            return img.naturalWidth > 0
        })).then(results => results.every(Boolean))""")
        expect(slides.first).to_have_css('opacity','1')
        assert backdrop.evaluate("e=>e.getAnimations({subtree:true}).length===0")
        for width,height in [(1440,960),(820,800),(390,844),(320,720)]:
            shot('ui023-'+name+'-'+str(width),width,height)
            a,b=backdrop.bounding_box(),form.bounding_box()
            assert abs(a['x'])<1 and abs(a['y'])<1 and abs(a['width']-width)<1 and abs(a['height']-height)<1,a
            assert abs(b['x']*2+b['width']-width)<=2 and b['x']>=0,b
            assert form.evaluate("e=>getComputedStyle(e).backdropFilter.includes('blur(')")
        page.set_viewport_size({'width':1440,'height':960})
    try:
        page.goto(url)
        expect(page.get_by_role('heading',name='Run your restaurant. Serve your guests.')).to_be_visible()
        assert_brand_fonts(page, 'landing')
        assert_glass(page, "landing", '.landing-page', '.landing-feature-card')
        assert page.get_by_text('Built around the work your restaurant already does.',exact=True).count()==0
        expect(page.locator('.landing-example')).to_have_count(0)
        expect(page.locator('.landing-feature-card')).to_have_count(4)
        assert '$4,284' not in page.locator('body').inner_text() and 'Live service' not in page.locator('body').inner_text()
        assert page.locator('.landing-hero-visual img').evaluate('(img)=>img.complete && img.naturalWidth>0')
        shot('landing-desktop',1440)
        shot('landing-mobile',390,844)
        shot('landing-320',320,720)
        page.get_by_role('link',name='Features',exact=True).click()
        expect(page.get_by_role('heading',name='Tools for every part of service')).to_be_in_viewport()
        shot('features-mobile',390,844)
        page.get_by_role('link',name='Workflow',exact=True).click()
        expect(page.get_by_role('heading',name='From registration to service')).to_be_in_viewport()
        page.get_by_role('link',name='Pricing',exact=True).click()
        expect(page.get_by_role('heading',name='Plans and onboarding')).to_be_in_viewport()
        page.get_by_role('link',name='Start registration').click()
        expect(page).to_have_url(url+'/signup')
        auth_layout('signup')
        page.goto(url+'/forgot-password')
        auth_layout('reset')
        page.goto(url+'/login?recovery=1')
        auth_layout('recovery')
        page.goto(url)
        page.get_by_role('link',name='Sign in',exact=True).click()
        expect(page).to_have_url(url+'/login')
        assert_brand_fonts(page, 'login')
        auth_layout('login')
        print('PASS landing mobile and desktop, image, four feature rows without illustrative widget, anchors, pricing disclosure and original auth links',flush=True)
        page.set_viewport_size({'width':1440,'height':960})
        page.locator('input[type=email]').first.fill(user['email'])
        page.locator('input[type=password]').first.fill('LocalOnly123!')
        page.get_by_label('Keep me signed in').check(force=True)
        page.locator('button.login-submit').click()
        expect(page.get_by_role('heading',name='No workspace yet')).to_be_visible()
        page.goto(url+'/accept-invite?invitationId=fixture-only')
        expect(page.get_by_role('heading',name='Accept manager invitation')).to_be_visible()
        page.get_by_role('button',name='Set or update my password first').click()
        expect(page.locator('input[type=password]')).to_have_count(2)
        auth_layout('invitation')
        page.goto(url+'/dashboard')
        expect(page.get_by_role('heading',name='No workspace yet')).to_be_visible()
        print('PASS UI-023 full-page auth and mobile layouts: login, signup, reset, recovery, invitation',flush=True)
        map_loads_before=sum(host=='unpkg.com' for host in external)
        page.get_by_role('link',name='Register your restaurant').click()
        expect(page.get_by_role('heading',name='Register your restaurant')).to_be_visible()
        assert_brand_fonts(page, 'restaurant registration')
        assert_glass(page, "restaurant registration", '.fp-workspace', '.fp-onboarding fieldset')
        expect(page.get_by_label('Account email')).to_have_value(user['email'])
        assert page.get_by_label('Account email').get_attribute('readonly') is not None
        page.get_by_role('button',name='Submit for approval').click()
        assert not attempts,attempts
        page.get_by_label('Restaurant name').fill('Fixture Bistro')
        page.get_by_label('Public URL slug').fill('Fixture Bistro')
        expect(page.get_by_label('Public URL slug')).to_have_value('fixture-bistro')
        page.get_by_label('Owner name').fill('Fixture Owner')
        page.get_by_label('Contact phone').fill('0700000000')
        page.get_by_label('Restaurant address / city').fill('Fixture Avenue')
        expect(page.get_by_text('Required details entered')).to_be_visible()
        assert sum(host=='unpkg.com' for host in external)==map_loads_before,external
        page.evaluate("document.activeElement.blur(); window.scrollTo(0,0); document.querySelector('.shell-content')?.scrollTo(0,0)")
        shot('registration-desktop',1440)
        page.get_by_label('Workspace appearance').select_option('dark')
        shot('registration-dark',1440)
        assert page.locator('#registration-slug-hint code').evaluate("el=>{const s=getComputedStyle(el);const rgb=v=>v.match(/\\d+/g).slice(0,3).map(Number);const lum=v=>rgb(v).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);const a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5}")
        page.get_by_label('Workspace appearance').select_option('light')
        shot('registration-mobile',390,844)
        page.get_by_role('button',name='Submit for approval').scroll_into_view_if_needed()
        shot('registration-mobile-submit',390,844)
        page.get_by_role('button',name='Choose a map pin').click()
        expect(page.get_by_label('Latitude')).to_be_visible()
        page.get_by_label('Latitude').fill('0.3476')
        page.get_by_label('Longitude').fill('32.5825')
        page.get_by_role('button',name='Hide map').click()
        button=page.get_by_role('button',name='Submit for approval')
        button.evaluate('(el)=>{el.click();el.click()}')
        expect(page.get_by_role('alert')).to_contain_text('Fixture application conflict')
        assert attempts==['create_registration_application'] and not creates and not submits,attempts
        expect(page.get_by_label('Restaurant name')).to_have_value('Fixture Bistro')
        button.evaluate('(el)=>{el.click();el.click()}')
        expect(page.get_by_role('heading',name='Approval pending')).to_be_visible()
        assert_brand_fonts(page, 'application status')
        assert len(creates)==1 and len(submits)==1, (creates,submits)
        assert attempts==['create_registration_application','create_registration_application'],attempts
        shot('status-mobile',390,844)
        shot('status-desktop',1440)
        print('PASS registration validation, retained form on rejection, optional map coordinates, one explicit create and submit, account email, original payload',flush=True)
        for st,title,reason in [('PENDING_VERIFICATION','Verification pending',None),('MORE_INFORMATION_REQUIRED','More information required','Fixture request: confirm address.'),('REJECTED','Application not approved','Fixture decision: application incomplete.'),('APPROVED','Application approved',None)]:
            applications[0].update(status=st,decision_reason=reason)
            page.get_by_role('button',name='Refresh status').click()
            expect(page.get_by_role('heading',name=title)).to_be_visible()
            if reason:expect(page.get_by_text(reason,exact=True)).to_be_visible()
        fail_status=True
        page.get_by_role('button',name='Refresh status').click()
        expect(page.get_by_role('alert')).to_contain_text('Fixture status unavailable',timeout=20000)
        expect(page.get_by_role('heading',name='Application approved')).to_be_visible()
        fail_status=False
        applications[0].update(status='MORE_INFORMATION_REQUIRED',decision_reason='Fixture address request')
        page.goto(url+'/application-status')
        expect(page.get_by_role('heading',name='More information required')).to_be_visible()
        expect(page.get_by_text('Fixture address request',exact=True)).to_be_visible()
        shot('status-information',1440)
        assert len(creates)==1 and len(submits)==1
        assert not errors,errors
        print('PASS five actual application statuses, decision reasons, direct protected status route, failed refresh retains last known state; no live requests',flush=True)
    except Exception:
        print('UI-014 diagnostic:',page.url,page.locator('body').inner_text()[:2000],errors,attempts,external,flush=True)
        page.screenshot(path=out/'failed.png',animations='disabled')
        raise
    finally:
        browser.close()

# Run public documentation acceptance on the same isolated production bundle.
import runpy
runpy.run_path('tests/ui_018_docs.py', run_name='__main__')
