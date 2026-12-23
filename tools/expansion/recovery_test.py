"""Offline browser regression test for project recovery and linked room copies."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import json
import zipfile

with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 1440, "height": 940})
    from disc_fixture import make_disc,mount,test_project
    disc=make_disc(tmp)
    errors = []
    def open_editor():
        page = context.new_page()
        page.set_default_timeout(5000)
        page.route("http://localhost/**", lambda route: route.fulfill(path=Path("ExpansionStudio.html"), content_type="text/html"))
        page.on("dialog", lambda dialog: dialog.accept())
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("http://localhost/editor")
        mount(page,disc)
        return page

    def click(label):
        page.get_by_role("button", name=label, exact=True).first.click()

    def project():
        with page.expect_download() as result:
            click("Save")
        return json.loads(result.value.path().read_text())

    page = open_editor()
    test_project(page,tmp)
    click("Snap 30 px")
    page.keyboard.press("ArrowRight")
    assert project()["rooms"][0]["objects"][0]["x"] == 330
    page.keyboard.press("Control+z")
    data = project()
    room = data["rooms"][0]
    assert room["objects"][0]["x"] == 300
    room["objects"][1]["target"] = room["id"]
    room["objects"][0]["events"] = [{"op":"Focus","value":room["objects"][1]["id"]},{"op":"Go","value":room["id"]},{"op":"Require","value":"Missing gear"}]
    archive = Path(tmp)/"test.zip"
    with zipfile.ZipFile(archive,"w") as z:
        z.writestr("project.json",json.dumps(data))
        z.writestr("Play.html","<script>throw Error('should never run')</script>")
    with page.expect_file_chooser() as chooser:
        click("Open")
    chooser.value.set_files(archive)
    page.get_by_text("Draft saved",exact=True).wait_for()
    click("Copy room")
    page.get_by_text("Draft saved",exact=True).wait_for()
    page.close()
    page = open_editor()
    click("Drafts")
    click("Restore")
    clone = project()["rooms"][-1]
    assert clone["name"]==room["name"]+" copy"
    assert clone["id"]!=room["id"]
    assert clone["objects"][1]["target"]==clone["id"]
    assert clone["objects"][0]["events"][0]["value"]==clone["objects"][1]["id"]
    assert clone["objects"][0]["events"][1]["value"]==clone["id"]
    click("Campaign")
    assert "No source for Missing gear" in page.locator("body").inner_text()
    assert not errors, errors
    print("Draft recovery, ZIP import, copy links, nudge, undo and validation passed")
