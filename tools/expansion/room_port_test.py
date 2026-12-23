"""Opt-in Disc 1 integration test. Run in tools/expansion after node build.mjs.

python room_port_test.py /path/to/parasite-eve-pc /path/to/disc1.bin
Uses isolated preferences, boots a new game, checks the native page hook and
passes the actual UI history back to the editor. No game data in the repo.
"""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests"))
from enemy_import_fights import Game, new_game_route


def run(page, exe, disc, work):
    page.set_default_timeout(60000)
    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    page.route("http://localhost/**", lambda route: route.fulfill(
        path=Path("ExpansionStudio.html"), content_type="text/html"))
    page.add_init_script("""window.sceneControls={request:async action=>{
      if(action!=='dialogue') throw Error('Unexpected request')
      return {lines:[window.reply]}
    }}""")
    page.goto("http://localhost/editor")
    with page.expect_file_chooser() as chooser:
        click("Choose disc image")
    chooser.value.set_files(disc)
    page.locator("article canvas").wait_for()
    page.locator("article").get_by_role("button", name="Dialogue", exact=True).click()
    page.locator(".maplist button").filter(has_text="M010").first.click()
    page.get_by_label("Edit scope").select_option("local")
    page.locator('textarea[aria-label$="page 9"]').fill("Man: Local.")
    with page.expect_download() as download:
        click("Save .pelang")
    pack = download.value.path().read_bytes()

    def configure(config):
        (config / "lang").mkdir()
        (config / "lang" / "studio.pelang").write_bytes(pack)
        (config / "pe_lang_selection.dat").write_bytes(b"PLS1" + pack[16:64])

    game = Game(exe, str(disc), work / "play", ini="Manage mods/Language packs=1\n",
                setup=configure, control_at=16990,
                boot_pad=[x for x in new_game_route() if x[0] < 16500])
    try:
        reply = game.ask("ui-state")
        row = json.loads(reply)["recent_pages"][-1]
        assert (row["map"], row["page"]) == (10, 9)
        assert "Local." in row["text"]
    finally:
        game.quit()

    page.evaluate("reply=>window.reply=reply", "ok ui-state " + reply)
    page.locator(".maplist button").filter(has_text="M001").first.click()
    click("Read recent dialogue")
    page.wait_for_function("document.querySelector('article select').value==='seen'")
    assert page.get_by_label("Edit scope").input_value() == "local"
    assert page.locator("article textarea").first.input_value() == "Man: Local."
    print("M010 override and game history passed")


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        run(browser.new_page(), Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), Path(tmp))
