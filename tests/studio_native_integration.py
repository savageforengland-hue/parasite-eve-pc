"""Opt-in end-to-end checks for Studio native content on a user's Disc 1.

Run after building parasite-eve-pc and test-mod-enemy-pack:
  PYTHONPATH=tests python tests/studio_native_integration.py DISC PNG
The PNG is user-supplied; no retail assets are written to the repository.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, os, shutil, sys
from PIL import Image
import enemy_import_fights as F
import enemy_import_nemesis as N

exe=Path('build/studio/addons/parasite-eve-pc').resolve()
disc=str(Path(sys.argv[1]).resolve())
picture=Path(sys.argv[2]).resolve()
fixture=Path('build/studio/addons/mods/enemy-pack-test/good').resolve()
with TemporaryDirectory(prefix='pe-studio-native-') as temp:
 root=Path(temp)
 fields=root/'fields';fields.mkdir()
 im=Image.open(picture).convert('RGB').resize((320,224));bg=Image.new('RGB',(320,240));bg.paste(im,(0,8));bg.save(fields/'M002-C000.png')
 npcs=root/'Studio-NPCs.tsv';npcs.write_text('2\t-1\t52\t3\t1\t-127\t0\t-5377\t0\t260\tTorres\tTorres: Studio test conversation.\n')
 os.environ['PE_STUDIO_FIELDS']=str(fields);os.environ['PE_STUDIO_NPCS']=str(npcs)
 game=F.Game(exe,disc,root/'field')
 try:
  assert game.room()['map']=='2'
  game.raw('capture '+str(root/'field-shot'))
  log=(game.config/'pe_mods.log').read_text(errors='replace')
  assert 'Studio field M002 camera 0 loaded' in log
  assert 'spawned Torres' in log and 'Studio NPC Torres dialogue opened' in log
  assert (root/'field-shot.ppm').is_file()
  output=os.getenv('STUDIO_TEST_ARTIFACT_DIR')
  if output: Image.open(root/'field-shot.ppm').save(Path(output)/'Studio-Native-Combined.png')
  print('Native field, disc NPC and dialogue passed',flush=True)
 finally:game.quit()
 del os.environ['PE_STUDIO_FIELDS'];del os.environ['PE_STUDIO_NPCS']
 if fixture.exists():
  rules=root/'Studio-Battles.tsv';rules.write_text('Tester\t123\t1\t0:40:100\n');os.environ['PE_STUDIO_ENEMIES']=str(rules)
  def setup(config):
   dest=config/'pe_enemies'/'good';shutil.copytree(fixture,dest)
   spec=json.loads((dest/'enemy.json').read_text());spec['attacks'][0]['range']=5000
   (dest/'enemy.json').write_text(json.dumps(spec))
  game=F.Game(exe,disc,root/'battle',setup=setup,ini='Cheats/God mode=1\n')
  try:
   game.ask('ini-set PE Enhancements/Debug/Fights/Imported enemy 1')
   game.ask("ini-set PE Enhancements/Debug/Fights/Room's enemies 1")
   F.start_fight(game,0,1);assert F.wait_battle(game) is not None;N.wait_joined(game)
   foe=next(e for e in game.battle()['enemies'] if e['type']==0xee);assert foe['max_hp']==123
   for _ in range(200):
    game.adv(20)
    if 'Studio attack 0 slot 0 power 40' in (game.config/'pe_mods.log').read_text(errors='replace'):break
   else:raise AssertionError('Scripted native attack did not start: '+N.status(game)['text'])
   print('Native imported enemy HP and attack rules passed',flush=True)
  finally:game.quit();del os.environ['PE_STUDIO_ENEMIES']
 else:print('Native enemy fixture not built; battle portion skipped',flush=True)
