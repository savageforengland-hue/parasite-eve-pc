"""Run against a local North American BIN. Only temporary files contain edits."""
from pathlib import Path
import sys, tempfile, zipfile, json
from playwright.sync_api import sync_playwright

def run(p, image, output):
    p.set_default_timeout(20000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def click(label):
        p.get_by_role("button",name=label,exact=True).first.click()
    with p.expect_file_chooser() as choice:click("Choose disc image")
    choice.value.set_files(image)
    p.locator("article canvas").wait_for()
    p.locator("article").get_by_role('button',name='Dialogue',exact=True).click()
    page=p.get_by_label("M001 page 62",exact=True)
    old=page.input_value()
    assert '{name}' in old
    page.fill("Missing control")
    assert 'Keep original' in p.locator('aside').last.inner_text() or 'Restore' in p.locator('aside').last.inner_text()
    page.fill("{name}: Wait!\n Give me a moment.")
    with p.expect_download() as d:click("Save .pelang")
    d.value.save_as(output/'test.pelang')
    if len(sys.argv)>2:p.screenshot(path=sys.argv[2])
    with p.expect_download() as d:click("Export ZIP")
    z=zipfile.ZipFile(d.value.path())
    assert z.read('lang/Studio-Dialogue.pelang')==(output/'test.pelang').read_bytes()
    assert len(json.loads(z.read("project.json"))['dialogue'])==1
    click("↶")
    assert page.input_value()==old
    click("↷")
    assert 'moment' in page.input_value()
    p.locator('article select').select_option('all')
    assert "2176 pages" in p.locator('article').inner_text()
    p.locator('article select').select_option('edited')
    click("Restore")
    assert page.input_value()==old
    assert not errors,errors
    print("Dialogue, controls, undo, redo, restore, shared bank and ZIP passed")
if __name__=='__main__':
    with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
        browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
        p=browser.new_page(viewport={'width':1500,'height':945})
        p.route("http://localhost/**",lambda route:route.fulfill(path=Path("ExpansionStudio.html"),content_type="text/html"))
        p.goto("http://localhost/editor")
        run(p,sys.argv[1],Path(sys.argv[3] if len(sys.argv)>3 else tmp))
