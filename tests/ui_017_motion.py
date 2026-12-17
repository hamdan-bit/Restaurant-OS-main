"""Exercise real animated scroll, history, interruption and shared surface motion."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from workspace_mock import mock, user

url = 'http://127.0.0.1:5175'
out = Path('/tmp/ui014')
out.mkdir(exist_ok=True)
titles = {'Features': 'Tools for every part of service', 'Workflow': 'From registration to service', 'Pricing': 'Plans and onboarding'}

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--disable-gpu'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='no-preference')
    page.route('**/*', lambda r: r.continue_() if urlparse(r.request.url).netloc == '127.0.0.1:5175' else r.abort())
    page.route_web_socket('**/*', lambda ws: None)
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
    expect(page.locator('.landing-feature-card').first).to_have_attribute('data-fp-motion-state','entered')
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
    page.close()

    page=browser.new_page(viewport={'width':1440,'height':960}, reduced_motion='no-preference')
    page.route('**/*', lambda r: mock(r,url))
    page.route_web_socket('**/*',lambda ws:None)
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click()
    expect(page.locator('.owner-page')).to_be_visible(timeout=15000)
    for role,selector in [('owner','.owner-ui005-metric'),('manager','.fp-glass-metric'),('platform','[data-platform-stat]')]:
        if role != 'owner':
            page.goto(url+'/'+role)
        expect(page.locator('.'+role+'-page')).to_be_visible(timeout=15000)
        # Some cards contain metrics; the group animates once rather than nesting effects.
        metric=page.locator(selector).first
        expect(metric).to_be_visible(timeout=15000)
        metric.scroll_into_view_if_needed()
        expect(metric).to_be_in_viewport()
        page.wait_for_function("(s)=>{const e=document.querySelector(s);return e && !!e.closest('[data-fp-motion-state=entered]')}",arg=selector)
        page.screenshot(path=out/('ui017-'+role+'.png'),animations='disabled')
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.fp-workspace button').first.evaluate("e=>getComputedStyle(e).transitionDuration")=='0s'
    print('PASS UI-017 owner, manager and platform shared component motion; preference disables decoration',flush=True)
    browser.close()
