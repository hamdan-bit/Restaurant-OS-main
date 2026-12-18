"""Exercise in-page scroll and verify normal preference has no route entrances."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from workspace_mock import mock, user
from ui_019_motion_helpers import monitor_surface_motion, assert_stable

url = 'http://127.0.0.1:5175'
out = Path('/tmp/ui014')
out.mkdir(exist_ok=True)
titles = {'Features': 'Tools for every part of service', 'Workflow': 'From registration to service', 'Pricing': 'Plans and onboarding'}

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--disable-gpu'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='no-preference')
    page.route('**/*', lambda r: r.continue_() if urlparse(r.request.url).netloc == '127.0.0.1:5175' else r.abort())
    page.route_web_socket('**/*', lambda ws: None)
    monitor_surface_motion(page)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script("""window.__scrollSamples=[];window.__motionStarts=[];
      window.addEventListener('scroll',()=>window.__scrollSamples.push({y:scrollY,active:document.querySelector('.landing-page')?.getAttribute('data-motion-scrolling')}),{passive:true});
      new MutationObserver(records=>{for(const r of records){const v=r.target.getAttribute('data-motion-scrolling');if(v)window.__motionStarts.push(v);if(r.oldValue)window.__motionStarts.push(r.oldValue)}}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-motion-scrolling'],attributeOldValue:true});""")
    page.goto(url)
    expect(page.locator('.landing-image-frame')).to_have_attribute('aria-busy', 'false')
    page.evaluate('document.fonts.ready')
    nav = page.get_by_role('navigation', name='Main navigation')
    scrolling = page.locator('.landing-page[data-motion-scrolling]')
    def go(label, animated=True, active=True):
        page.evaluate('window.__scrollSamples=[]; window.__motionStarts=[]')
        link = nav.get_by_role('link', name=label, exact=True)
        link.click()
        expect(page).to_have_url(url+'/#'+label.lower())
        if animated:
            page.wait_for_function("(id)=>window.__motionStarts.includes(id)",arg=label.lower())
        expect(scrolling).to_have_count(0)
        heading = page.get_by_role('heading', name=titles[label])
        expect(heading).to_be_in_viewport()
        expect(heading).to_be_focused()
        if active:
            expect(link).to_have_attribute('aria-current','location')
        if animated:
            samples = page.evaluate('window.__scrollSamples')
            actual = {s['y'] for s in samples if s['active']==label.lower()}
            assert len(actual) >= 3, (label, samples, errors)
        assert not errors, errors

    try:
        go('Features')
    except:
        print('Motion diagnostics',page.evaluate("({y:scrollY,doc:document.documentElement.scrollHeight,view:innerHeight,starts:window.__motionStarts,samples:window.__scrollSamples,focus:document.activeElement?.id,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,feature:document.getElementById('features')?.getBoundingClientRect().top})"),errors,flush=True)
        raise
    assert_stable(page,'.landing-feature-card')
    page.screenshot(path=out/'ui017-features-mobile.png',animations='disabled')
    go('Pricing')
    page.screenshot(path=out/'ui017-pricing-mobile.png',animations='disabled')
    go('Features')
    go('Workflow')
    length = page.evaluate('history.length')
    go('Workflow', animated=False)
    assert page.evaluate('history.length') == length
    go('Features')
    nav.get_by_role('link',name='Pricing',exact=True).click(no_wait_after=True)
    expect(scrolling).to_have_attribute('data-motion-scrolling','pricing')
    page.mouse.wheel(0,-250)
    expect(scrolling).to_have_count(0)
    go('Workflow')
    go('Features')
    go('Pricing')
    page.go_back()
    expect(page).to_have_url(url+'/#features')
    expect(scrolling).to_have_count(0)
    expect(page.get_by_role('heading',name=titles['Features'])).to_be_in_viewport()
    page.emulate_media(reduced_motion='reduce')
    go('Pricing', animated=False)
    assert page.evaluate('getComputedStyle(document.documentElement).scrollBehavior')=='auto'
    assert page.locator('.landing-feature-card').first.evaluate("e=>getComputedStyle(e).animationName")=='none'
    print('PASS UI-017 real intermediate scroll positions, active links, focus, repeated links, history, interruption and reduced motion',flush=True)
    page.emulate_media(reduced_motion='no-preference')
    page.goto(url+'/signup')
    assert_stable(page,'.signup-card')
    assert_stable(page,'.signup-step-panel')
    page.close()

    page=browser.new_page(viewport={'width':1440,'height':960}, reduced_motion='no-preference')
    monitor_surface_motion(page)
    page.route('**/*', lambda r: mock(r,url))
    page.route_web_socket('**/*',lambda ws:None)
    page.goto(url+'/login')
    assert_stable(page,'.login-heading')
    assert_stable(page,'.login-form')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible(timeout=15000)
    for role,selector in [('owner','.owner-ui005-metric'),('manager','.fp-glass-metric'),('platform','[data-platform-stat]')]:
        if role != 'owner':
            page.goto(url+'/'+role)
        expect(page.locator('.'+role+'-page')).to_be_visible(timeout=15000)
        # Real values render immediately. No route fade or stagger on any role.
        metric=page.locator(selector).first
        expect(metric).to_be_visible(timeout=15000)
        metric.scroll_into_view_if_needed()
        expect(metric).to_be_in_viewport()
        assert_stable(page,'.shell-content')
        assert_stable(page,selector)
        grid=page.locator('.fp-metric-grid').first
        expect(grid).to_be_visible()
        assert grid.evaluate("e=>getComputedStyle(e).gap")=='1px'
        if role=='owner':
            assert page.locator('.owner-ui005-metric').evaluate_all("els=>els.every(el=>el.children.length===2)")
            expect(page.get_by_text('Latest 50 orders',exact=False)).to_be_visible()
        elif role=='platform':
            assert page.locator('[data-platform-stat]').evaluate_all("els=>els.every(el=>el.children.length===2)")
            expect(grid.get_by_text('Estimated monthly plan value',exact=True)).to_be_visible()
            expect(page.get_by_text('Estimated plan value uses UGX prices;',exact=False)).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.screenshot(path=out/('ui019-'+role+'-mobile.png'),animations='disabled')
        page.set_viewport_size({'width':1440,'height':960})
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.screenshot(path=out/('ui017-'+role+'.png'),animations='disabled')
        path={'owner':'/owner/orders','manager':'/manager/orders/incoming','platform':'/platform/registrations'}[role]
        # Follow the actual in-app route rather than only reloading it.
        page.locator('.fp-links a[href="'+path+'"]').first.click()
        expect(page).to_have_url(url+path)
        assert_stable(page,'.shell-content')
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.fp-workspace button').first.evaluate("e=>getComputedStyle(e).transitionDuration")=='0s'
    print('PASS UI-019 owner, manager and platform stable routes, compact counters with retained scope, responsive metrics, reduced motion',flush=True)
    browser.close()
