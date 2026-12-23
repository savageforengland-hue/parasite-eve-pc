from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
import zipfile,json
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda err: (print(err),errors.append(str(err))))
    page.set_default_timeout(15000)
    page.route("http://localhost/**",lambda route:route.fulfill(path=Path("ExpansionStudio.html") if route.request.url.endswith("editor") else Path(tmp)/"Play.html",content_type="text/html"))
    page.goto("http://localhost/editor")
    def click(text):
        page.get_by_role('button',name=text,exact=True).first.click()
    def move(x,y):
        page.keyboard.down(x)
        page.clock.run_for(y)
        page.keyboard.up(x)
    def travel(x,y):
        for key,delta in [('d',x),('s',y)]:
            if delta<0:key={'d':'a','s':'w'}[key]
            move(key,abs(delta)*4)
    from disc_fixture import make_disc,mount,test_project
    disc=make_disc(tmp)
    mount(page,disc)
    test_project(page,tmp)
    click("Field")
    click("Room settings")
    click("Campaign")
    click("Music")
    click("＋ New pattern")
    page.locator('.grid button').first.click()
    click("▶ Preview")
    click("■ Stop")
    with page.expect_download() as wav: click("Save WAV")
    assert wav.value.path().read_bytes()[:4]==b"RIFF"
    click("Calls")
    click("＋ Write call")
    click("Models")
    obj=Path(tmp)/'sample.obj'
    obj.write_text("v 0 0 0\nv 0 1 0\nv 1 0 0\nf 1 2 3\n")
    with page.expect_file_chooser() as chooser: click("＋ Import file")
    chooser.value.set_files(obj)
    click('Bake as new GLB')
    page.get_by_text("sample baked",exact=True).first.wait_for()
    with page.expect_download() as result: click("Export ZIP")
    z=zipfile.ZipFile(result.value.path())
    print(z.namelist(),errors)
    assert any(x.endswith('.glb') for x in z.namelist())
    assert json.loads(z.read('project.json'))['sounds'][0]['notes'][0]==1
    z.extract('Play.html',tmp)
    page.goto("http://localhost/play")
    with page.expect_file_chooser() as chooser: click("Choose disc image")
    chooser.value.set_files(disc)
    page.get_by_text("Start campaign").wait_for()
    page.clock.install(time=1000000000)
    page.clock.pause_at(1000000002)
    click('Start campaign')
    travel(0,72)
    travel(672,-184)
    click('E  ·  Control door')
    assert 'Requires Brass key' in page.locator('body').inner_text()
    click('Back')
    travel(0,184)
    travel(-672,-72)
    travel(180,72)
    click('E  ·  Brass key')
    click('Continue')
    with page.expect_download() as progress: click("Save progress")
    slot=Path(tmp)/'progress.json'
    progress.value.save_as(slot)
    click('Restart')
    click('Start campaign')
    with page.expect_file_chooser() as picker: click('Load progress')
    picker.value.set_files(slot)
    page.get_by_text("Bag  Brass key",exact=False).wait_for()
    travel(492,-184)
    click('E  ·  Control door')
    click('Continue')
    travel(380,52)
    click('E  ·  Sentinel')
    click('Ability')
    click('Attack')
    click('Continue')
    travel(320,-144)
    click('E  ·  Transmitter')
    assert 'Signal restored' in page.locator('body').inner_text()
    assert not errors, errors
    print('Campaign passed')
