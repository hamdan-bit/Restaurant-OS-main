"""Real pending-image loader, landing motion and reduced-motion acceptance."""
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlparse
from ui_016_glass import assert_glass

url='http://127.0.0.1:5175'
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='no-preference')
    pending=[]
    page.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).netloc=='127.0.0.1:5175' else r.abort())
    page.route('**/images/auth-table-service.jpg',lambda r:pending.append(r))
    page.route_web_socket('**/*',lambda ws:None)
    page.add_init_script("""window.__fpReveals=[];const animate=Element.prototype.animate;Element.prototype.animate=function(...args){if(this.hasAttribute('data-scroll-reveal'))window.__fpReveals.push(this.id);return animate.apply(this,args)}""")
    page.goto(url,wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Run your restaurant. Serve your guests.')).to_be_visible()
    expect(page.locator('.landing-image-frame')).to_have_attribute('aria-busy','true')
    expect(page.locator('.landing-image-loading')).to_be_visible()
    assert page.locator('.landing-image-loading .food-loader').evaluate("e=>getComputedStyle(e,'::before').animationName")=='fp-progress-016'
    assert page.locator('.landing-copy').evaluate("e=>getComputedStyle(e).animationName")=='fp-rise-016'
    assert pending
    pending.pop().continue_()
    expect(page.locator('.landing-image-frame')).to_have_attribute('aria-busy','false')
    expect(page.locator('.landing-image-loading')).to_have_count(0)
    assert_glass(page,'landing motion','.landing-page','.landing-feature-card')
    page.locator('#workflow').scroll_into_view_if_needed()
    page.wait_for_function("window.__fpReveals.includes('workflow')")
    page.emulate_media(reduced_motion='reduce')
    assert page.locator('.landing-copy').evaluate("e=>getComputedStyle(e).animationName")=='none'
    assert page.evaluate("getComputedStyle(document.documentElement).scrollBehavior")=='auto'
    assert page.locator('#workflow').evaluate("e=>getComputedStyle(e).opacity")=='1'
    # A failed image must also clear the loading state, rather than trap the page.
    page.goto(url,wait_until='domcontentloaded')
    expect(page.locator('.landing-image-frame')).to_have_attribute('aria-busy','true')
    assert pending
    pending.pop().abort()
    expect(page.locator('.landing-image-frame')).to_have_attribute('aria-busy','false')
    expect(page.locator('.landing-image-loading')).to_have_count(0)
    expect(page.get_by_role('link',name='Register your restaurant')).to_be_visible()
    print('PASS UI-016 actual pending image, scroll reveal, reduced motion, image failure recovery',flush=True)
    browser.close()

# Preserve the established workflow and run the new acceptance on the same bundle.
import runpy
runpy.run_path('tests/ui_017_motion.py', run_name='__main__')
