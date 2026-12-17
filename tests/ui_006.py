"""UI-006, browser isolated synthetic REST writes, QR PNG decoded locally."""
from pathlib import Path
from urllib.parse import urlparse, parse_qs
import os, json, time, hashlib
from playwright.sync_api import sync_playwright, expect
from workspace_mock import mock, user, data
from PIL import Image
import zxingcpp

url='http://127.0.0.1:5175'
out=Path(os.getenv('TMPDIR','/tmp'))/'ui006'
out.mkdir(exist_ok=True)
rid=data['restaurant']['id']
stamp='2026-12-16T12:00:00Z'
group={'id':'group1','name':'Size','maxSelect':1,'required':False,'options':[{'id':'option1','name':'Large','priceDelta':500}]}
categories=[{'id':'cat-1','restaurant_id':rid,'name':'Drinks','description':'Beverages','sort_order':7,'is_published':False},{'id':'cat-2','restaurant_id':rid,'name':'Meals','description':None,'sort_order':9,'is_published':True}]
items=[{'id':'item-1','restaurant_id':rid,'category_id':'cat-1','name':'Spiced tea','description':'Tea','price':3000,'is_available':False,'is_published':True,'image_url':url+'/broken-menu-photo.jpg','dietary_tags':['VEGAN'],'modifier_groups':[group],'happy_hour_price':2000,'happy_hour_start':'15:00:00','happy_hour_end':'16:00:00'}, {'id':'item-2','restaurant_id':rid,'category_id':'cat-2','name':'Long menu name '*20,'description':None,'price':0,'is_available':True,'is_published':False,'image_url':None,'dietary_tags':[],'modifier_groups':[],'happy_hour_price':None,'happy_hour_start':None,'happy_hour_end':None}]
tables=[{'id':'table-1','restaurant_id':rid,'name':'Patio','capacity':4,'is_active':False},{'id':'table-2','restaurant_id':rid,'name':'Terrace','capacity':2,'is_active':True}]
seats=[{'id':'seat-1','restaurant_id':rid,'table_id':'table-1','name':'Patio A','is_active':False},{'id':'seat-2','restaurant_id':rid,'table_id':'table-2','name':'Terrace B','is_active':True}]
qrs=[]
records={'menu_items':items,'menu_categories':categories,'restaurant_tables':tables,'seats':seats,'qr_codes':qrs}
writes=[]; blocked=[]; errors=[]
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,HEAD,OPTIONS,POST,PATCH','Access-Control-Expose-Headers':'Content-Range'}
def handler(r):
    u=urlparse(r.request.url); method=r.request.method; name=u.path.split('/')[-1]
    if u.netloc==urlparse(url).netloc and name=='broken-menu-photo.jpg': return r.fulfill(status=404,body='')
    if u.netloc=='127.0.0.1:54321':
        if method=='OPTIONS': return r.fulfill(headers=headers,body='')
        if u.path.startswith('/rest/v1/') and '/rpc/' not in u.path:
            if method=='HEAD': return r.fulfill(headers=dict(headers,**{'Content-Range':'*/0'}),body='')
            if name in records:
                rows=records[name]
                if method=='GET': return r.fulfill(json=rows,headers=dict(headers,**{'Content-Range':f'0-{len(rows)-1}/{len(rows)}' if rows else '*/0'}))
                if method in ('POST','PATCH'):
                    payload=json.loads(r.request.post_data)
                    writes.append((name,method,payload))
                    if payload.get('name')=='Reject fixture': return r.fulfill(status=400,json={'message':'Fixture save rejected.'},headers=headers)
                    if method=='POST':
                        assert payload['restaurant_id']==rid
                        row=dict(id='new-'+name+'-'+str(len(rows)),created_at=stamp,**payload)
                        if name=='qr_codes': row['is_active']=True
                        rows.append(row)
                    else:
                        ident=parse_qs(u.query)['id'][0].removeprefix('eq.')
                        row=next(x for x in rows if x['id']==ident)
                        row.update(payload)
                    time.sleep(.2)
                    return r.fulfill(json=row,headers=headers)
            if method not in ('GET','HEAD'):
                blocked.append((name,method));return r.abort()
    return mock(r,url)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce',accept_downloads=True)
    page.set_default_timeout(15000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',handler); page.route_web_socket('**/*',lambda ws:None)
    button=lambda n:page.get_by_role('button',name=n,exact=True)
    def go(path):
        page.goto(url+path)
        try: expect(page.locator('.ui006-inventory')).to_be_visible(timeout=15000)
        except AssertionError:
            print('Route diagnostic:',page.url,page.locator('body').inner_text()[:2000],errors,flush=True)
            raise
    def shot(name,width=1440):
        page.set_viewport_size({'width':width,'height':960 if width>500 else 844})
        page.wait_for_timeout(250)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        page.screenshot(path=out/(name+'.png'),animations='disabled',full_page=True)
    page.goto(url+'/login')
    page.locator('input[type=email]').first.fill(user['email'])
    page.locator('input[type=password]').first.fill('LocalOnly123!')
    page.get_by_label('Keep me signed in').check(force=True)
    page.locator('button.login-submit').click();expect(page.locator('.owner-page')).to_be_visible()
    go('/owner/menu')
    grid=page.get_by_role('grid',name='Menu inventory')
    expect(grid).to_be_visible()
    expect(grid.get_by_text('Spiced tea',exact=True)).to_be_visible()
    expect(grid.get_by_text('Unavailable',exact=True)).to_be_visible()
    expect(grid.locator('[aria-label="No menu image"]').first).to_be_visible()
    page.get_by_role('searchbox',name='Search menu').fill('missing')
    expect(page.get_by_text('No matching menu items.')).to_be_visible()
    button('Clear filters').click()
    page.get_by_role('combobox',name='Availability filter').click()
    page.get_by_role('option',name='Unavailable',exact=True).click()
    expect(grid.get_by_text('Spiced tea',exact=True)).to_be_visible()
    row=grid.locator('[data-id="item-1"]')
    row.get_by_role('button',name='Quick edit').click()
    row.locator('[data-field=name] input').fill('Reject fixture')
    row.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('Fixture save rejected.')).to_be_visible()
    row=grid.locator('[data-id="item-1"]')
    row.get_by_role('button',name='Cancel',exact=True).click()
    expect(grid.get_by_text('Spiced tea',exact=True)).to_be_visible()
    row=grid.locator('[data-id="item-1"]')
    row.get_by_role('button',name='Quick edit').click()
    row.locator('[data-field=name] input').fill('Edited tea')
    row.get_by_role('button',name='Save',exact=True).click()
    expect(grid.get_by_text('Edited tea',exact=True)).to_be_visible()
    assert items[0]['modifier_groups']==[group] and items[0]['dietary_tags']==['VEGAN'] and items[0]['happy_hour_price']==2000
    assert set(writes[-1][2])=={'name','category_id','price','is_available'}
    go('/owner/menu');assert page.get_by_text('OWNER WORKSPACE',exact=True).count()==0;expect(grid.get_by_text('Edited tea',exact=True)).to_be_visible()
    shot('menu-grid')
    button('Add menu item').click()
    dialog=page.get_by_role('dialog',name='Create menu item')
    dialog.get_by_label('Item name',exact=False).fill('   ')
    dialog.get_by_label('Price',exact=False).first.fill('-1')
    dialog.get_by_role('button',name='Save changes').click()
    expect(dialog.get_by_text('Enter a name.')).to_be_visible()
    expect(dialog.get_by_text('Enter a non-negative price',exact=False)).to_be_visible()
    dialog.get_by_label('Item name',exact=False).fill('Zero price sample')
    dialog.get_by_label('Price',exact=False).first.fill('0')
    dialog.get_by_label('Available to order',exact=False).uncheck()
    count=len(writes)
    dialog.get_by_role('button',name='Save changes').dblclick()
    expect(dialog).to_have_count(0)
    expect(grid.get_by_text('Zero price sample',exact=True)).to_be_visible()
    assert len(writes)==count+1 and items[-1]['price']==0 and items[-1]['is_available'] is False
    button('Add menu item').click();dialog.get_by_label('Item name',exact=False).fill('Not saved')
    dialog.get_by_role('button',name='Cancel',exact=True).click()
    button('Discard changes').click()
    expect(dialog).to_have_count(0);assert len(writes)==count+1
    shot('menu-mobile',390)
    button('Add menu item').click();shot('menu-create-mobile',390)
    dialog.get_by_role('button',name='Cancel',exact=True).click()
    go('/owner/tables')
    expect(page.get_by_text('Configured capacity: 4')).to_be_visible();expect(page.get_by_text('Inactive',exact=True).first).to_be_visible()
    button('Edit table').first.click();d=page.get_by_role('dialog',name='Edit table')
    d.get_by_label('Table name').fill('Patio updated');d.get_by_role('button',name='Save changes').click()
    expect(page.get_by_text('Patio updated',exact=True)).to_be_visible()
    assert tables[0]['is_active'] is False
    button('Edit seat').first.click();d=page.get_by_role('dialog',name='Edit seat')
    d.get_by_label('Seat name').fill('Patio seat updated');d.get_by_role('button',name='Save changes').click()
    expect(page.get_by_text('Patio seat updated')).to_be_visible()
    assert seats[0]['table_id']=='table-1' and seats[0]['is_active'] is False
    shot('tables-mobile',390)
    go('/owner/qr-codes');button('Generate QR code').click()
    d=page.get_by_role('dialog',name='Generate dine-in QR code')
    d.get_by_role('combobox').nth(1).click();page.get_by_role('option',name='Patio seat updated').click()
    d.get_by_role('combobox').nth(0).click();page.get_by_role('option',name='Terrace',exact=True).click()
    expect(d.get_by_role('combobox').nth(1)).to_contain_text('All seats at this table')
    d.get_by_role('combobox').nth(1).click();page.get_by_role('option',name='Terrace B').click()
    d.get_by_role('button',name='Save changes').click();expect(button('Download PNG')).to_be_visible()
    assert qrs[0]['table_id']=='table-2' and qrs[0]['seat_id']=='seat-2'
    with page.expect_download() as info: button('Download PNG').click()
    download=info.value; image_path=out/'decoded-test-qr.png'; download.save_as(image_path)
    decoded=zxingcpp.read_barcode(Image.open(image_path))
    assert decoded is not None
    payload=urlparse(decoded.text); query=parse_qs(payload.query)
    assert payload.netloc=='127.0.0.1:5175' and payload.path=='/r/lakeside'
    assert query['tableId']==['table-2'] and query['seatId']==['seat-2']
    assert hashlib.sha256(query['qrToken'][0].encode()).hexdigest()==qrs[0]['token_hash']
    image_path.unlink()
    shot('qr-mobile',390)
    button('Revoke').click();button('Revoke QR code').click()
    expect(page.get_by_text('Revoked',exact=True)).to_be_visible();assert not qrs[0]['is_active']
    go('/owner/qr-codes');expect(button('Download PNG')).to_have_count(0)
    items.clear();categories.clear();go('/owner/menu')
    expect(button('Add menu item')).to_be_disabled();expect(page.get_by_text('No categories yet.')).to_be_visible()
    assert not blocked,blocked
    assert not errors,errors
    browser.close()
    print('UI006 PASS catalogue filters, rejected and persisted row edits, untouched modifiers, zero/unavailable create, duplicate prevention, cancel, mobile, table/seat, QR decode/hash/revoke, empty category')
