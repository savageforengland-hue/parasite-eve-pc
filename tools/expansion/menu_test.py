"""Pass disc, Subway project, menu and finder screenshot paths."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,zipfile
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1500,'height':945}); p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 p.on("dialog",lambda d:d.accept())
 with p.expect_file_chooser() as f:click('Open')
 f.value.set_files(sys.argv[2])
 p.set_default_timeout(6000)
 click('Studio room 451 - Subway')
 def menu(name):return p.locator('nav summary').filter(has_text=name)
 menu('Assets').click()
 p.wait_for_timeout(200)
 p.screenshot(path=sys.argv[3])
 p.keyboard.press('ArrowDown')
 assert p.evaluate("document.activeElement.dataset.command")=='Models'
 p.keyboard.press('Escape')
 def search(term):
  p.keyboard.press('Control+k')
  p.get_by_label('Search Studio').fill(term)
 search('Walker')
 print(p.locator('.matches').inner_text()[:130])
 p.screenshot(path=sys.argv[4])
 p.keyboard.press('Enter')
 print(p.locator('main summary').all_text_contents()[:14])
 route=p.locator("main summary").filter(has_text="Walking route")
 route.click()
 p.wait_for_timeout(100)
 search("Walker")
 p.keyboard.press("Enter")
 assert route.locator("..").evaluate("d=>d.open")
 for group,tabs in [('Scenes',['Disc scenes','Campaign','Live scene']),('Story',['Events','Calls']),('Assets',['Models','Music','Sounds','Equipment'])]:
  for t in tabs:
   menu(group).click()
   click(t)
   assert p.locator('[aria-current="page"]').get_attribute('data-command')==t
 for t in ['Game content','Dialogue','Enemies','Field']:click(t)
 p.set_viewport_size({'width':840,'height':720})
 menu('Assets').click()
 print(p.locator('nav').bounding_box(),menu('Assets').locator('..').locator('.flyout').bounding_box())
 assert not errors,errors
