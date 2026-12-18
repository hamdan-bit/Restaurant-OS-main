"""Public help centre: navigation, accurate independent guide routes and responsive access."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from workspace_mock import mock, user
from ui_019_motion_helpers import monitor_surface_motion, assert_stable

url='http://127.0.0.1:5175'
out=Path('/tmp/ui014')
out.mkdir(exist_ok=True)
guides={
    'overview':'FairPrice documentation',
    'register-restaurant':'Register your restaurant',
    'account-access':'Sign in and manage your account',
    'menu-and-categories':'Manage your menu and categories',
    'tables-and-qr':'Set up tables, seats and QR codes',
    'staff-and-managers':'Invite managers and manage access',
    'orders-and-reports':'Review orders, payments and sales reports',
    'billing-and-settings':'Manage billing and restaurant settings',
    'manage-orders':'Process incoming and active orders',
    'kitchen-and-floor':'Coordinate kitchen and floor service',
    'record-payments':'Record customer payments and find customers',
    'place-order':'Browse a menu and place an order',
    'pay-and-track':'Pay for and track your order',
    'review-restaurants':'Review registrations and tenant accounts',
    'platform-operations':'Manage platform operations',
    'troubleshooting':'Troubleshoot common issues'
}

def guide_path(slug):
    return '/docs' if slug=='overview' else '/docs/'+slug

with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='no-preference')
    monitor_surface_motion(page)
    errors=[]
    unexpected=[]
    def route(r):
        if urlparse(r.request.url).netloc=='127.0.0.1:5175':
            return r.continue_()
        # No live auth, tenant data, analytics, or external search is needed for public docs.
        unexpected.append((r.request.method,urlparse(r.request.url).path))
        return r.abort()
    page.route('**/*',route)
    page.route_web_socket('**/*',lambda ws:None)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    nav=page.get_by_role('navigation',name='Main navigation')
    expect(nav.get_by_role('link',name='Documentation',exact=True)).to_be_visible()
    assert page.locator('.landing-nav-links a').all_text_contents()==['Features','Workflow','Pricing','Documentation']
    nav.get_by_role('link',name='Documentation',exact=True).click()
    expect(page).to_have_url(url+'/docs')
    expect(page.get_by_role('heading',name=guides['overview'],level=1)).to_be_visible()
    assert page.locator('h1').count()==1
    expect(page.get_by_role('navigation',name='Documentation topics').get_by_role('link')).to_have_count(len(guides))
    expect(page.get_by_role('navigation',name='Guides by audience').get_by_role('link')).to_have_count(6)
    # Verify the actual grid geometry: overflow alone misses collapsed or misplaced columns.
    def assert_desktop_grid(width):
        expect(page.locator('.docs-topic-toggle')).to_be_hidden()
        main=page.locator('.docs-main').bounding_box()
        side=page.locator('.docs-sidebar').bounding_box()
        assert main and side and main['x']>=side['x']+side['width'], (width,main,side)
        assert main['width'] >= width-560, (width,main)
        if width>1140:
            right=page.locator('.docs-right').bounding_box()
            assert right and right['x']>=main['x']+main['width'],(width,right,main)
            assert abs(right['y']-main['y'])<3,(width,right,main)
        else:
            expect(page.locator('.docs-right')).to_be_hidden()
        assert abs(side['y']-main['y'])<3,(width,side,main)
        assert page.locator('.docs-guide-card').first.bounding_box()['width']>=220
    assert_desktop_grid(1440)
    assert_stable(page,'.docs-article')
    page.evaluate('document.fonts.ready')
    page.screenshot(path=out/'ui018-docs-desktop.png',animations='disabled')
    for width in [1280,1024,820]:
        page.set_viewport_size({'width':width,'height':900})
        assert_desktop_grid(width)
        if width==1024:
            page.screenshot(path=out/'ui018-docs-tablet.png',animations='disabled')
    page.set_viewport_size({'width':1440,'height':960})
    search=page.get_by_role('searchbox',name='Search guides')
    search.fill('unmatchable-zzzz')
    expect(page.get_by_role('status')).to_have_text('No matching guides')
    page.get_by_role('button',name='Clear documentation search').click()
    expect(search).to_have_value('')
    search.fill('QR codes')
    expect(page.locator('.docs-search-results').get_by_role('link',name=guides['tables-and-qr'],exact=False)).to_be_visible()
    search.press('Enter')
    expect(page).to_have_url(url+'/docs/tables-and-qr')
    expect(page.get_by_role('heading',name=guides['tables-and-qr'],level=1)).to_be_visible()
    assert_stable(page,'.docs-article')
    expect(page.get_by_role('heading',name='Generate a QR code',level=2)).to_be_visible()
    toc=page.get_by_role('navigation',name='On this page')
    toc.get_by_role('link',name='Generate a QR code',exact=True).click()
    expect(page).to_have_url(url+'/docs/tables-and-qr#generate-qr-code')
    heading=page.get_by_role('heading',name='Generate a QR code',level=2)
    expect(heading).to_be_focused()
    expect(heading).to_be_in_viewport()
    page.reload()
    expect(heading).to_be_in_viewport()
    expect(heading).to_be_focused()
    page.screenshot(path=out/'ui018-qr-guide.png',animations='disabled')
    for slug,title in guides.items():
        page.goto(url+guide_path(slug))
        expect(page.get_by_role('heading',name=title,level=1)).to_be_visible()
        assert page.locator('h1').count()==1
        assert page.locator('.docs-section h2').count()>=2
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),slug
        expect(page.locator('.docs-sidebar [aria-current=page]')).to_have_count(1)
    page.goto(url+'/docs/orders-and-reports')
    expect(page.get_by_text('The overview filters the latest 50 loaded orders',exact=False)).to_be_visible()
    page.goto(url+'/docs/tables-and-qr')
    expect(page.get_by_text('A reservation or shift calendar is not available',exact=False)).to_be_visible()
    page.goto(url+'/docs/not-a-real-guide')
    expect(page.get_by_role('heading',name='Guide not found')).to_be_visible()
    page.get_by_role('link',name='Browse documentation',exact=False).click()
    expect(page).to_have_url(url+'/docs')
    assert not [r for r in unexpected if r[0] not in ['GET','HEAD']],unexpected
    assert not errors,errors
    print('PASS UI-018 public landing document link, 16 direct guide routes, search, no-match, keyboard navigation, anchored sections, unknown guide, accurate scope disclosures',flush=True)

    for width in [390,320]:
        page.set_viewport_size({'width':width,'height':844 if width==390 else 720})
        page.goto(url)
        expect(page.get_by_role('navigation',name='Main navigation').get_by_role('link',name='Documentation',exact=True)).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
        page.get_by_role('link',name='Documentation',exact=True).click()
        expect(page.get_by_role('heading',name=guides['overview'],level=1)).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
        expect(page.locator('.docs-sidebar')).to_be_hidden()
        article=page.locator('.docs-article').bounding_box()
        toggle_box=page.locator('.docs-topic-toggle').bounding_box()
        assert article and toggle_box and article['width']>=width-24,(width,article)
        assert article['y']>=toggle_box['y']+toggle_box['height'],(width,article,toggle_box)
        assert page.locator('.docs-guide-card').first.bounding_box()['width']>=240
        page.screenshot(path=out/('ui018-mobile-'+str(width)+'.png'),animations='disabled')
        toggle=page.get_by_role('button',name='Browse guides')
        expect(toggle).to_have_attribute('aria-expanded','false')
        toggle.click()
        expect(toggle).to_have_attribute('aria-expanded','true')
        page.get_by_role('navigation',name='Documentation topics').get_by_role('link',name=guides['place-order'],exact=True).click()
        expect(page).to_have_url(url+'/docs/place-order')
        expect(toggle).to_have_attribute('aria-expanded','false')
        page.locator('.docs-mobile-contents summary').click()
        page.get_by_role('navigation',name='On this page').get_by_role('link',name='Choose dine-in or remote checkout').click()
        expect(page.get_by_role('heading',name='Choose dine-in or remote checkout')).to_be_focused()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
        page.screenshot(path=out/('ui018-customer-'+str(width)+'.png'),animations='disabled')
    page.close()

    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.route('**/*',lambda r:mock(r,url))
    page.route_web_socket('**/*',lambda ws:None)
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible(timeout=20000)
    page.get_by_role('button',name='Help & FAQ').click()
    page.get_by_role('link',name='Read FairPrice documentation',exact=False).click()
    expect(page).to_have_url(url+'/docs/menu-and-categories')
    expect(page.get_by_role('heading',name=guides['menu-and-categories'],level=1)).to_be_visible()
    page.goto(url+'/owner')
    expect(page.locator('.owner-page')).to_be_visible(timeout=20000)
    print('PASS UI-018 mobile widths 320/390, on-page navigation and authenticated workspace help link; owner session retained',flush=True)
    browser.close()
