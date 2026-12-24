"""Browser smoke test against a disposable local database and built frontend."""

import json
import os
import re
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import sync_playwright
from team_browser import navigate, register


def test_research():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            page = register(browser, "Reviewer", uuid4().hex + "@example.org")
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            navigate(page, "research")
            page.get_by_text("Prediction withheld", exact=True).wait_for()
            page.get_by_label("Replay event count").press("Home")
            page.get_by_text(re.compile("At least five observations")).wait_for()
            for name in [
                "Experiments",
                "Decoy simulator",
                "Intelligence",
                "Evidence graph",
            ]:
                page.get_by_role("button", name=name, exact=True).click()
                if name == "Experiments":
                    page.get_by_label("Test capture").select_option("2")
                    page.get_by_label("Graph experiment").select_option(
                        "Temporal memory"
                    )
                    page.get_by_text(re.compile("452,697 retained")).wait_for()
                if name == "Decoy simulator":
                    page.get_by_text("SSH decoy", exact=True).first.wait_for()
                if name == "Intelligence":
                    page.get_by_text("Update IP intelligence").wait_for()
            source = page.get_by_label("Graph source")
            source.select_option("isolated")
            page.get_by_text(re.compile("Import lab observations")).click()
            sample = {
                "src_ip": "192.0.2.2",
                "eventid": "cowrie.session.connect",
                "timestamp": "2023-11-14T17:00:00Z",
            }
            example = (
                Path(__file__).resolve().parents[1] / "docs/examples/isolated.json"
            )
            records = [sample] + json.loads(example.read_text())
            page.get_by_label("Observations", exact=True).set_input_files(
                {
                    "name": "lab.json",
                    "mimeType": "application/json",
                    "buffer": json.dumps(records).encode(),
                }
            )
            page.get_by_role("button", name="Import observations").click()
            page.get_by_text("Cowrie lab", exact=True).wait_for()
            page.get_by_text("Prediction withheld", exact=True).wait_for()
            if os.getenv("TEST_EXPLAINER"):
                page.get_by_text(
                    re.compile("GNNExplainer · Three influential")
                ).wait_for()
            source.select_option("team")
            page.get_by_text("No observations yet", exact=True).wait_for()
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    test_research()
