"""Run against a disposable server. Uses independent browser sessions."""

import os
import re
from uuid import uuid4

from playwright.sync_api import sync_playwright
from team_browser import navigate, register


def test_live_exercise():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            suffix = uuid4().hex + "@example.org"
            admin = register(browser, "Training lead", suffix)
            navigate(admin, "team")
            target = "viewer-" + suffix
            admin.get_by_label("Teammate email").fill(target)
            admin.get_by_role("button", name="Generate code").click()
            viewer = register(
                browser, "Observer", target, admin.locator("code").inner_text()
            )
            viewer.set_viewport_size({"width": 390, "height": 844})
            errors = []
            for page in [viewer, admin]:
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.set_default_timeout(20000)
            navigate(admin, "dashboard")
            admin.get_by_role("link", name="Start simulation", exact=True).click()
            admin.get_by_text("Automatic response schedule", exact=True).wait_for()
            admin.get_by_text("Model validation & blind prediction", exact=False).click()
            if os.getenv("CONSOLE_PREVIEW"):
                admin.set_viewport_size({"width": 1440, "height": 1850})
            admin.get_by_text("Predict observation →", exact=True).click()
            admin.get_by_text("User-supplied observation", exact=False).wait_for()
            admin.get_by_text("Model validation & blind prediction", exact=False).click()
            admin.get_by_role("button", name="Evaluator mode", exact=True).click()
            users = admin.get_by_label("Team member or demo account")
            users.select_option(
                value=users.locator("option")
                .filter(has_text=target)
                .get_attribute("value")
            )
            launch = admin.get_by_role("button", name="Launch Simulation")
            admin.get_by_role("button", name="DDoS", exact=True).click()
            launch.click()
            viewer.get_by_text("Service degraded", exact=True).wait_for()
            viewer.get_by_role("button", name="Test service").click()
            viewer.get_by_text("Server check", exact=False).wait_for()
            panel = admin.get_by_role("article", name="DDoS simulation")
            panel.get_by_text("Model support for", exact=False).wait_for()
            assert viewer.get_by_text("Emergency stop", exact=True).count() == 0
            viewer.get_by_text("Acknowledge exercise", exact=True).click()
            admin.get_by_text("Warning acknowledged", exact=True).wait_for()
            viewer.reload()
            viewer.get_by_text("Warning acknowledged", exact=True).wait_for()
            admin.get_by_label("Mitigation strategy").select_option("alternate")
            admin.get_by_role("button", name="Mitigate", exact=True).click()
            viewer.get_by_text(re.compile("Applied.*scrubbing")).wait_for()
            panel.get_by_text("11,850", exact=True).first.wait_for()
            if os.getenv("CONSOLE_PREVIEW"):
                panel.screenshot(path=os.environ["CONSOLE_PREVIEW"])
            viewer.get_by_text("Check lab service", exact=True).click()
            viewer.get_by_role("status").filter(has_text="cap 600 req/s").wait_for()
            if os.getenv("EXERCISE_PREVIEW"):
                viewer.screenshot(path=os.environ["EXERCISE_PREVIEW"])
            admin.get_by_text("Start recovery", exact=True).click()
            viewer.get_by_text("DDoS · Recovering", exact=True).wait_for()
            viewer.get_by_text("DDoS · Restored", exact=True).wait_for(timeout=30000)
            viewer.get_by_text(
                "Example service restored at 100% availability.", exact=True
            ).wait_for()
            admin.get_by_text(re.compile("Exercise history and performance")).click()
            admin.locator("summary").filter(has_text=target).click()
            admin.get_by_role("slider", name=re.compile("Replay step")).press("Home")
            admin.get_by_text(re.compile("Exercise launched")).wait_for()
            with admin.expect_download() as result:
                admin.get_by_text("Download report", exact=True).click()
            report = result.value.path().read_text()
            assert (
                "DDoS · Restored" in report
                and "CONTROL EVIDENCE" in report
                and "CICIDS2017" in report
                and "scrubbing" in report
                and "Warning acknowledged" in report
            )
            admin.get_by_role("button", name="Suspicious login", exact=True).click()
            launch.click()
            viewer.get_by_text("No, report", exact=True).click()
            admin.get_by_text("Unrecognized activity reported", exact=True).wait_for()
            admin.get_by_text("Emergency stop", exact=True).click()
            viewer.get_by_text("Suspicious login · Stopped", exact=True).wait_for()
            navigate(admin, "dashboard")
            center = admin.get_by_role("region", name="Simulation center")
            center.get_by_text("Stopped", exact=True).wait_for()
            if os.getenv("CENTER_PREVIEW"):
                admin.screenshot(path=os.environ["CENTER_PREVIEW"])
            navigate(admin, "alerts")
            row = admin.get_by_role("row").filter(has_text="DDoS · Restored")
            row.get_by_text(target, exact=True).wait_for()
            row.get_by_text("Open exercise case", exact=False).click()
            admin.wait_for_url("**/incidents?case=*")
            assert not errors, errors
        finally:
            browser.close()


if __name__ == "__main__":
    test_live_exercise()
