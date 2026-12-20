"""Run with python Tests/workspace.py from any directory with Playwright and Chromium."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = 'ck:sample-ol:lines:v1'

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

@contextmanager
def server():
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as http:
        Thread(target=http.serve_forever,daemon=True).start()
        try:
            yield 'http://127.0.0.1:'+str(http.server_port)+'/'
        finally:
            http.shutdown()

def check(browser,url,locale,width,height):
    touch=width<740
    errors=[]
    page=browser.new_page(viewport={'width':width,'height':height},locale=locale,has_touch=touch)
    page.set_default_timeout(4000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    # No public requests or live map server needed to test the drawing workspace.
    page.route('https://**/*',lambda r:r.abort())
    page.goto(url)
    need=page.locator
    assert need('html').get_attribute('lang')==locale[:2]
    assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
    click=page.tap if touch else page.click
    def point(x,y,button='left'):
        if touch:
            page.touchscreen.tap(x,y)
        else:
            page.mouse.click(x,y,button=button)
    if not touch:
        assert need('#layers').is_visible()
        bar=need('#layers h2')
        old=bar.bounding_box()
        page.mouse.move(old['x']+25,old['y']+15)
        page.mouse.down()
        page.mouse.move(old['x']+95,old['y']+57,steps=4)
        page.mouse.up()
        assert bar.bounding_box()['x']>old['x']+60
        click('#layers .maximize')
        assert need('#layers.max').is_visible()
        click('#layers .maximize')
        click('#layers .bar button:first-of-type')
        assert need('#layers').is_hidden()
        click('#layersTask')
        assert bar.is_visible()
        click('#layersBtn')
    click('#example')
    page.fill('#name','Route 1')
    click('#form .primary')
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k))?.length===1",arg=KEY)
    assert need('#count').inner_text()=='1'
    page.reload()
    click('#library')
    assert need('#rows tr').count()==1
    click('#rows button:nth-child(2)')
    assert need('#coords tr').count()==5
    page.select_option('#crs','EPSG:3857')
    assert float(need('#coords td').nth(1).inner_text())>1000000
    with page.expect_download() as downloaded:
        click('#saveGeo')
    feat=json.loads(downloaded.value.path().read_text(encoding='utf8'))
    assert feat['properties']['name']=='Route 1'
    assert abs(feat['geometry']['coordinates'][0][0]-32.86)<.001
    click('#inspector .bar button:last-child')
    if not touch:
        click('#archive .bar button:last-child')
    click('#draw')
    point(int(width*.27),220)
    point(int(width*.45),270)
    assert need('#finish').is_enabled()
    click('#undo')
    assert need('#finish').is_disabled()
    point(int(width*.5),240)
    if touch:
        click('#finish')
    else:
        point(670,302,'right')
    assert need('#editor').is_visible()
    page.fill('#name','Route 2')
    click('#library')
    assert need('#rows tr').count()==1
    assert need('#editor').is_visible()!=touch
    click('#lang')
    assert need('html').get_attribute('lang')!=locale[:2]
    click('#editorTask')
    assert need('#name').input_value()=='Route 2'
    click('#form .primary')
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).length===2",arg=KEY)
    stored=page.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)
    assert len(stored)==2 and len(stored[1]['coordinates'])==2
    if not need('#archive').is_visible():
        click('#library')
    page.fill('#search','Route 2')
    assert need('#rows tr').count()==1
    with page.expect_download() as downloaded:
        click('#exportAll')
    matches=json.loads(downloaded.value.path().read_text(encoding='utf8'))
    assert len(matches['features'])==1 and matches['features'][0]['properties']['name']=='Route 2'
    page.fill('#search','')
    click('[data-sort="number"]')
    assert need('#rows tr').first.locator('td').nth(1).inner_text()=='Route 2'
    click('#archive .bar button:last-child')
    if not touch:
        point(410,250,'right')
        click('#startHere')
        assert need('#drawBar').is_visible()
        page.mouse.dblclick(520,296)
        need('#editor').wait_for()
        click('#discard')
        page.keyboard.press('d')
        point(415,275)
        point(560,230)
        page.keyboard.press('Enter')
        need('#editor').wait_for()
        page.keyboard.press('Escape')
        assert not need('#editor').is_visible()
        click('#editorTask')
        click('#discard')
    assert page.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)==stored
    assert not errors,errors
    print(locale,width,'passed',flush=True)
    page.close()

def first_pan(browser,url):
    page=browser.new_page(viewport={'width':1280,'height':720})
    page.set_default_timeout(5000)
    page.route('https://**/*',lambda route:route.abort())
    page.goto(url)

    def drag_once(focused_panel):
        assert page.locator(f'#{focused_panel}:focus').count()==1
        start,resolution=page.evaluate('[view.getCenter()[0],view.getResolution()]')
        page.mouse.move(500,320)
        page.mouse.down()
        try:
            page.mouse.move(640,320,steps=10)
            # Measure before release so inertial motion cannot mask a missed gesture.
            moved=(start-page.evaluate('view.getCenter()[0]'))/resolution
            assert moved>100, (focused_panel,moved)
        finally:
            page.mouse.up()
        assert page.locator(f'#{focused_panel}').is_visible()

    drag_once('layers')
    page.click('#example')
    page.click('#form .primary')
    page.wait_for_function('!view.getAnimating() && !view.getInteracting()')
    x,y=page.evaluate("""() => {
        const point=source.getFeatures()[0].getGeometry().getCoordinates()[2];
        return map.getPixelFromCoordinate(point);
    }""")
    page.locator('#map').click(position={'x':x,'y':y})
    page.wait_for_selector('#inspector:focus')
    drag_once('inspector')
    page.close()
    print('First drag on load and after selecting a line passed',flush=True)

def interactions(browser,url):
    def sample(title):
        page.click('#example')
        page.fill('#name',title)
        page.click('#form .primary')
        page.wait_for_function("name=>JSON.parse(localStorage.getItem('ck:sample-ol:lines:v1'))?.some(r=>r.name===name)",arg=title)

    def wheel(focus,delta):
        page.wait_for_function('!view.getAnimating() && !view.getInteracting()')
        zoom=page.evaluate('view.getZoom()')
        page.mouse.move(630,310)
        page.mouse.wheel(0,delta)
        page.wait_for_function('([z,dy])=>(view.getZoom()-z)*dy<0',arg=[zoom,delta])
        page.wait_for_function('!view.getAnimating() && !view.getInteracting()')
        assert page.evaluate('document.activeElement.id')==focus
        assert page.evaluate("""() => {
            const xy=map.getCoordinateFromPixel(map.getEventPixel({clientX:630,clientY:310}));
            return $('position').textContent===xy.map(v=>v.toFixed(1)).join('  /  ')+' m';
        }""")

    page=browser.new_page(viewport={'width':1280,'height':720},locale='tr-TR')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(5000)
    page.route('https://**/*',lambda r:r.abort())
    page.goto(url)
    wheel('layers',-120)
    sample('A')
    x,y=page.evaluate('map.getPixelFromCoordinate(source.getFeatures()[0].getGeometry().getCoordinates()[2])')
    page.locator('#map').click(position={'x':x,'y':y})
    page.wait_for_selector('#inspector:focus')
    wheel('inspector',120)
    assert page.is_visible('#inspector')
    page.click('#library')
    page.fill('#search','A')
    zoom=page.evaluate('view.getZoom()')
    page.hover('#search')
    page.mouse.wheel(0,120)
    page.wait_for_timeout(450)
    assert page.evaluate('view.getZoom()')==zoom
    wheel('search',-120)
    assert page.input_value('#search')=='A'
    page.keyboard.press('Escape')
    assert page.is_visible('#archive') and not page.input_value('#search')
    sample('B')
    page.locator('#rows tr').nth(1).locator('button').first.click()
    assert page.locator('#lineName').inner_text().startswith('B ·')
    page.wait_for_function("""() => selected.getGeometry().getCoordinates().every(c=>{
        const [x,y]=map.getPixelFromCoordinate(c);
        return $('map').contains(document.elementFromPoint(x,y+$('map').getBoundingClientRect().top));
    })""")
    with page.expect_download() as d:
        page.click('#saveGeo')
    assert json.loads(d.value.path().read_text(encoding='utf8'))['properties']['name']=='B'
    page.click('#archive .maximize')
    page.click('#draw')
    assert page.is_hidden('#archive')
    page.mouse.click(404,285)
    page.mouse.click(525,312)
    page.click('#library')
    assert page.is_hidden('#drawBar')
    page.fill('#search','B')
    page.keyboard.press('Escape')
    page.keyboard.press('Escape')
    assert page.is_hidden('#archive') and page.is_enabled('#finish') and page.is_visible('#drawBar')
    page.click('#cancel')
    assert not errors,errors
    print('Wheel focus, records, inspector, drawing behind windows passed',flush=True)
    page.close()

def storage(browser,url):
    ctx=browser.new_context(locale='en-US')
    ctx.route('https://**/*',lambda r:r.abort())
    a,b=ctx.new_page(),ctx.new_page()
    errors=[]
    for page in (a,b):
        page.set_default_timeout(5000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.click('#example')
    a.fill('#name','A')
    b.fill('#name','B')
    a.click('#form .primary')
    b.click('#form .primary')
    for page in (a,b):
        page.wait_for_function("document.querySelector('#count').textContent==='2'")
    stored=a.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)
    assert sorted(r['name'] for r in stored)==['A','B']
    b.click('#library')
    b.locator('#rows tr').first.locator('button').nth(1).click()
    previous=b.inner_text('#lineName')
    a.click('#example')
    a.click('#form .primary')
    b.wait_for_function("document.querySelector('#count').textContent==='3'")
    assert previous==b.inner_text('#lineName')
    # A malformed row must not hide valid old work or be dropped on a later save.
    a.evaluate('([k,rows])=>localStorage.setItem(k,JSON.stringify(rows))',[KEY,[stored[0],None]])
    b.wait_for_function("document.querySelector('#count').textContent==='1'")
    b.click('#example')
    b.click('#form .primary')
    b.wait_for_function('k=>JSON.parse(localStorage.getItem(k)).length===3',arg=KEY)
    assert b.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)[:2]==[stored[0],None]
    # A broken file cannot be overwritten by a new line, which remains exportable.
    a.evaluate("k=>localStorage.setItem(k,'broken')",KEY)
    a.reload()
    a.click('#example')
    a.click('#form .primary')
    a.wait_for_function("document.querySelector('#status').innerText.includes('tab only')")
    assert a.evaluate('k=>localStorage.getItem(k)',KEY)=='broken'
    a.click('#library')
    with a.expect_download() as d:
        a.click('#exportAll')
    assert len(json.loads(d.value.path().read_text(encoding='utf8'))['features'])==1
    assert not errors,errors
    ctx.close()
    print('Concurrent tabs, old records, corrupt storage and recovery export passed',flush=True)

def pinch(browser,url):
    page=browser.new_page(has_touch=True,viewport={'width':390,'height':844},locale='tr-TR')
    page.set_default_timeout(5000)
    page.route('https://**/*',lambda r:r.abort())
    page.goto(url)
    page.tap('#example')
    page.tap('#form .primary')
    page.tap('#library')
    page.tap('#rows button:nth-child(2)')
    assert page.is_visible('#inspector')
    initial=page.evaluate('view.getZoom()')
    session=page.context.new_cdp_session(page)

    def fingers(event,span):
        points=[dict(id=i,x=195+sign*span,y=228) for i,sign in enumerate((-1,1))] if span else []
        session.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=points))

    fingers('touchStart',40)
    for span in range(44,100,6):
        fingers('touchMove',span)
    fingers('touchEnd',0)
    page.wait_for_function('z=>view.getZoom()>z+0.5',arg=initial)
    assert page.is_visible('#inspector') and page.locator('#coords tr').count()==5
    page.close()
    print('Pinch to zoom with selected line passed',flush=True)

def delayed_engine(browser,url):
    page=browser.new_page(locale='tr-TR')
    page.set_default_timeout(6000)
    pending=[]
    page.route('**/lib/ol/ol.js',lambda route:pending.append(route))
    page.route('https://**/*',lambda route:route.abort())
    page.goto(url,wait_until='commit')
    page.wait_for_selector('header[inert] #example')
    page.wait_for_selector('#boot')
    page.mouse.click(10,10)
    assert pending
    pending[0].continue_()
    page.wait_for_selector('#boot',state='detached')
    page.click('#example')
    assert page.locator('#editor').is_visible()
    print('Delayed engine passed',flush=True)
    page.close()

if __name__=='__main__':
    with server() as url, sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome')
        first_pan(browser,url)
        interactions(browser,url)
        storage(browser,url)
        pinch(browser,url)
        delayed_engine(browser,url)
        for case in [('tr-TR',1280,720),('en-US',1024,768),('tr-TR',375,812),('en-US',320,640)]:
            check(browser,url,*case)
        browser.close()
