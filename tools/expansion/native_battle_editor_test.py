from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page();p.set_default_timeout(30000)
 p.route('http://localhost/**',lambda r:r.fulfill(path=Path('ExpansionStudio.html'),content_type='text/html'))
 p.goto('http://localhost/editor')
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 def fill(label,value):
  q=p.get_by_label(label,exact=True).last;q.fill(value);q.press('Tab')
 with p.expect_file_chooser() as f:click('Choose disc image')
 f.value.set_files(sys.argv[1]);p.locator('article canvas').wait_for()
 click('Enemies');click('＋ New enemy');fill('Native pack name','Tester');fill('Maximum HP','123');fill('Attack power','40')
 assert p.get_by_label('Native attack slot (0–3)').input_value()=='0'
 with p.expect_download() as d:click('Export native battle rules')
 d.value.save_as('/tmp/studio-battles.tsv')
 assert Path('/tmp/studio-battles.tsv').read_text().splitlines()[1]=='Tester\t123\t1\t0:40:100'
 p.locator('select').filter(has=p.locator('option:text-is("Heal")')).first.select_option(label='Heal')
 fill('Healing','20');fill('At or below HP %','50')
 click('＋ Add battle action')
 p.locator('select').filter(has=p.locator('option:text-is("Heal")')).last.select_option(label='Wait')
 with p.expect_download() as d:click('Export native battle rules')
 d.value.save_as('/tmp/studio-support-export.tsv')
 assert Path('/tmp/studio-support-export.tsv').read_text().splitlines()[1]=='Tester\t123\t2\t-2:20:50\t-1:5:100'
 print('Editor native battle rules export passed')
