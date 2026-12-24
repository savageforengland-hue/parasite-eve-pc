"""Opt-in native route test. Pass the user's Disc 1 image, never a bundled game asset."""
from pathlib import Path
import os, sys, tempfile
from enemy_import_fights import Game

root = Path(tempfile.mkdtemp(prefix='studio-route-'))
npcs = root / 'Studio-NPCs.tsv'
# A short route in the real M002 floor around the existing native demo spawn.
npcs.write_text('2\t-1\t52\t3\t1\t-127\t0\t-5377\t0\t260\tTorres\tHello.\t-27,-5377\n')
os.environ['PE_STUDIO_NPCS'] = str(npcs)
game = Game(Path('build/studio/addons/parasite-eve-pc').resolve(), sys.argv[1], root / 'play')
try:
    game.adv(100)
    log = (game.config / 'pe_mods.log').read_text(errors='replace')
    assert 'Studio NPC Torres route started at' in log, log[-3000:]
    print('Native disc NPC route started on the room floor')
finally:
    game.quit()
