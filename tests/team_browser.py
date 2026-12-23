"""Run against a disposable local database. Creates a new organization and three users."""
import json
import os
import re
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4
from playwright.sync_api import sync_playwright

ORIGIN = "http://127.0.0.1:" + str(int(os.getenv("TEST_PORT", "8080")))


def register(browser, name, email, invitation=None):
    page = browser.new_page()
    page.set_default_timeout(60000)
    page.goto(ORIGIN + "/register")
    assert page.locator("button[type=submit]").count() == 0
    if invitation:
        page.get_by_text("Join with code", exact=True).click()
        page.get_by_label("Invitation code").fill(invitation)
    else:
        page.get_by_text("Create organization", exact=True).click()
        page.get_by_label("Organization name").fill("Smoke test team")
    page.get_by_placeholder("Alex Rivera").fill(name)
    page.get_by_placeholder("alex@company.com").fill(email)
    password = uuid4().hex
    for i in range(2):
        page.locator("input[type=password]").nth(i).fill(password)
    page.locator("button[type=submit]").click()
    page.wait_for_url("**/login")
    page.get_by_placeholder("name@company.com").fill(email)
    page.locator("input[type=password]").fill(password)
    page.locator("button[type=submit]").click()
    page.wait_for_url("**/dashboard")
    return page


def navigate(page, path):
    page.locator(f'a[href="/{path}"]:visible').first.click()


def test_team():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            email = uuid4().hex + "@example.org"
            admin = register(browser, "Team owner", email)
            navigate(admin, "team")
            admin.get_by_label("Teammate email").fill("viewer-" + email)
            admin.get_by_role("button", name="Generate code").click()
            invitation = admin.locator("code").inner_text()
            viewer = register(browser, "Observer", "viewer-" + email, invitation)
            admin.get_by_text("2 members · 2 online").wait_for()
            # Invite an analyst, then keep the lab open while they register.
            admin.get_by_label("Teammate email").fill("analyst-" + email)
            admin.get_by_label("Invitation role").select_option("analyst")
            with admin.expect_response("**/api/auth/invite"):
                admin.get_by_role("button", name="Generate code").click()
            admin.get_by_text(invitation, exact=True).wait_for(state="hidden")
            code = admin.locator("code").inner_text()
            navigate(viewer, "incidents")
            navigate(admin, "simulation")
            admin.get_by_text("Lab active", exact=True).wait_for()
            analyst = register(browser, "Investigator", "analyst-" + email, code)
            navigate(analyst, "simulation")
            admin.locator("#target option").filter(has_text="analyst-" + email).wait_for(state="attached")
            for page in (admin, analyst):
                dropdown = page.get_by_label("Team member or demo account")
                dropdown.select_option(value=dropdown.locator("option").filter(has_text="viewer-" + email).get_attribute("value"))
                assert dropdown.locator("option").count() == 4
            admin.get_by_role("button", name="Launch Simulation").click()
            analyst.get_by_text("Lab locked", exact=True).wait_for()
            analyst.get_by_role("button", name="Reset lab state").click()
            admin.get_by_text("Lab active", exact=True).wait_for()
            admin.locator("ol").get_by_text(re.compile("Reset lab state.*viewer-")).wait_for()
            viewer.get_by_title("Inspect Details").first.click()
            viewer.get_by_role("dialog").get_by_text(re.compile("viewer-" + email)).wait_for()
            navigate(admin, "incidents")
            admin.get_by_title("Inspect Details").first.click()
            admin.get_by_label("Investigation note").fill("Check evidence")
            admin.get_by_text("Add note", exact=True).click()
            viewer.get_by_text("Check evidence", exact=True).wait_for()
            assert viewer.get_by_label("Investigation note").count() == 0

            assert viewer.locator('a[href="/models"]').count() == 0
            viewer.goto(ORIGIN + "/models")
            viewer.wait_for_url("**/dashboard")
            admin.get_by_role("button", name="Close modal").click()
            navigate(admin, "models")
            admin.get_by_text("Classifier ranking", exact=True).wait_for()
            admin.get_by_role("button", name="Random forest", exact=True).click()
            admin.get_by_text("What influenced the score?", exact=True).wait_for()
            counts = admin.locator("dl").inner_text()
            admin.get_by_label("Attack score threshold").press("ArrowRight")
            assert admin.locator("dl").inner_text() != counts
            admin.get_by_role("button", name="Show confusion matrix").click()
            admin.get_by_text("Confusion matrix", exact=True).wait_for()
            with admin.expect_download() as download:
                admin.get_by_role("button", name="Download JSON").click()
            assert download.value.suggested_filename == "vyuha-reference-benchmark.json"
            admin.get_by_role("button", name="Local report").click()
            admin.get_by_text("UNSW-NB15 · Public benchmark", exact=True).wait_for(state="hidden")
            navigate(analyst, "models")
            analyst.get_by_role("button", name="Gradient boosting", exact=True).click()
            analyst.get_by_text("Feature effects unavailable", exact=True).wait_for()
            for page in (admin, analyst, viewer):
                navigate(page, "events")
                page.get_by_text(re.compile("Active model.*flow-v1")).wait_for()
            record = {"uid": "flow-check", "ts": 1700000000, "id.orig_h": "192.0.2.1",
                      "id.resp_h": "192.0.2.2", "proto": "tcp", "duration": 0.01,
                      "orig_pkts": 1, "resp_pkts": 0, "orig_ip_bytes": 56, "resp_ip_bytes": 0}
            admin.get_by_label("Sensor logs").set_input_files({
                "name": "flows.json", "mimeType": "application/json",
                "buffer": json.dumps([record]).encode(),
            })
            admin.get_by_role("button", name="Import records").click()
            admin.get_by_text(re.compile("1 imported.*1 scored.*1 flagged")).wait_for()
            viewer.get_by_text("Connection flow-check").wait_for()
            assert viewer.get_by_role("button", name="Open incident").count() == 0
            analyst.get_by_role("button", name="Awaiting review · 1").click()
            analyst.get_by_role("button", name="Open incident").click()
            viewer.get_by_role("link", name="Incident open").click()
            viewer.get_by_label("Incident order").select_option("risk")
            viewer.get_by_text("Risk 100/100 · flow-v1").wait_for()
            viewer.get_by_title("Inspect Details").click()
            viewer.get_by_role("dialog").get_by_text(re.compile("Suggested class Backdoor")).wait_for()
            with viewer.expect_download() as result:
                viewer.get_by_role("button", name="Download investigation report").click()
            assert "Connection flow-check" in result.value.path().read_text()
            viewer.get_by_role("button", name="Close modal").click()
            navigate(viewer, "events")
            assert viewer.get_by_role("button", name="Create collector key").count() == 0
            admin.get_by_role("button", name="Create collector key").click()
            key = admin.get_by_label("Collector key", exact=True).input_value()
            admin.get_by_role("button", name="Hide key").click()
            with TemporaryDirectory() as folder:
                command = [sys.executable, "tools/stream_logs.py", "examples/monitor.ndjson",
                           "--server", ORIGIN, "--state", str(Path(folder) / "state.json"),
                           "--from-start", "--once"]
                for _ in range(2):
                    subprocess.run(command, check=True, env={**os.environ, "VYUHA_COLLECTOR_KEY": key})
            viewer.get_by_text(re.compile("Possible ATT&CK T1046")).wait_for()
            viewer.get_by_text(re.compile("120000 outgoing bytes")).wait_for()
            analyst.get_by_role("button", name="Patterns · 1").click()
            analyst.get_by_text("Label for retraining", exact=True).click()
            analyst.get_by_label("Verified class").select_option("Normal")
            analyst.get_by_role("button", name="Save label").click()
            admin.get_by_text(re.compile("Reviewed · Normal")).wait_for()
            with admin.expect_download() as result:
                admin.get_by_role("button", name="Export labels").click()
            rows = result.value.path().read_text().splitlines()
            assert len(rows) == 2 and rows[1].endswith(",Normal")
            assert "192.0.2" not in rows[1]
            admin.get_by_role("button", name="Revoke key").click()
            admin.get_by_role("button", name="Stop collector and revoke").click()
            admin.get_by_role("button", name="Create collector key").wait_for()
        finally:
            browser.close()


if __name__ == "__main__":
    test_team()
