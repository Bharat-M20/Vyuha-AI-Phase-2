"""Run against a disposable local database. Creates a new organization and two users."""
import os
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
            navigate(viewer, "incidents")
            navigate(admin, "simulation")
            admin.get_by_role("button", name="Launch Simulation").click()
            viewer.get_by_title("Inspect Details").first.click()
            navigate(admin, "incidents")
            admin.get_by_title("Inspect Details").first.click()
            admin.get_by_label("Investigation note").fill("Check evidence")
            admin.get_by_text("Add note", exact=True).click()
            viewer.get_by_text("Check evidence", exact=True).wait_for()
            assert viewer.get_by_label("Investigation note").count() == 0
        finally:
            browser.close()


if __name__ == "__main__":
    test_team()
