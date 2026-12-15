"""Abstract choropleth fixture; no real geographic data or network requests."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from urllib.parse import urlparse
import os

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui005'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda r:r.continue_() if urlparse(r.request.url).netloc=='127.0.0.1:5175' else r.abort())
    page.route_web_socket('**/*',lambda ws: None)
    page.goto(url+'/tests/fixtures/internal/owner-analytics.html')
    expect(page.get_by_role('heading',name='Synthetic regional distribution')).to_be_visible()
    expect(page.locator('.owner-chart svg').first).to_be_visible()
    page.locator('summary').focus(); page.keyboard.press('Enter')
    expect(page.get_by_role('table')).to_be_visible()
    expect(page.get_by_role('rowheader',name='Fixture C')).to_be_visible()
    expect(page.get_by_role('cell',name='12',exact=True)).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    page.screenshot(path=out/'synthetic-regional-chart.png',full_page=True,animations='disabled')
    browser.close()
    print('PASS synthetic choropleth fixture, keyboard-readable aggregate table, mobile width, no external traffic')
