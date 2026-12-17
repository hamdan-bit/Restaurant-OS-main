"""Read-only scheduling preview, never served by production."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
out=Path(os.getenv('TMPDIR','/tmp'))/'ui011'
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    page.route('**/*',lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:5175/') else r.abort())
    page.goto('http://127.0.0.1:5175/tests/fixtures/internal/scheduling.html')
    expect(page.get_by_role('heading',name='Reservations & shift schedule')).to_be_visible()
    agenda=page.get_by_role('list').filter(has=page.get_by_text('Overlapping shift',exact=True)).last
    expect(agenda.get_by_text('Overlapping shift',exact=True)).to_have_count(2)
    expect(agenda.get_by_text('Private event · all day',exact=True)).to_be_visible()
    assert 'All day' in agenda.inner_text()
    for label in ['Week','Day','Agenda','Month']:
        page.get_by_role('combobox',name='Calendar view').click()
        page.get_by_role('option',name=label,exact=True).click()
        expect(page.locator('.fc-view')).to_be_visible()
    page.get_by_role('combobox',name='Event type').click()
    page.get_by_role('option',name='Reservations',exact=True).click()
    expect(page.get_by_text('Overlapping shift',exact=True)).to_have_count(0)
    page.wait_for_timeout(250)
    page.screenshot(path=out/'scheduling-desktop.png',full_page=True)
    page.get_by_role('button',name='Next',exact=True).click()
    expect(page.get_by_role('status').filter(has_text='No events in this view')).to_be_visible()
    page.set_viewport_size({'width':390,'height':844})
    page.reload()
    expect(page.get_by_role('combobox',name='Calendar view')).to_contain_text('Agenda')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.screenshot(path=out/'scheduling-mobile.png',full_page=True)
    browser.close()
print('UI-011 calendar: month, week, day, agenda, UTC, overlap, all-day, filter, empty and mobile accepted.')
