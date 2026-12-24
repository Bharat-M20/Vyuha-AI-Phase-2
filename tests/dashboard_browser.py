"""Test a new workspace and a simulated response in a disposable browser session."""

import os
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import sync_playwright
from team_browser import ORIGIN, register


def example(route):
    response = route.fetch()
    data = response.json()
    counts = [
        9,
        15,
        11,
        22,
        31,
        25,
        14,
        35,
        53,
        42,
        27,
        20,
        23,
        35,
        26,
        37,
        61,
        46,
        37,
        41,
        28,
        24,
        40,
        31,
    ]
    data["statistics"].update(totalUsers=8, totalLogs=sum(counts), totalAlerts=32)
    data["metrics"].update(activeThreats=4, eventsPerMinute=2)
    analytics = data["analytics"]
    analytics.update(
        severityDistribution=dict(HIGH=5, MEDIUM=11, LOW=16),
        incidentStatus=dict(OPEN=3, RESOLVED=19),
        history=[
            dict(_id=i + 144, total=n, failed=n // 6) for i, n in enumerate(counts)
        ],
    )
    analytics["queue"] = [
        dict(
            _id=str(i),
            incidentType=name,
            severity=level,
            createdAt=analytics["start"] + (167 - i) * 3600000,
        )
        for i, (name, level) in enumerate(
            [
                ("Unusual sign-in activity", "HIGH"),
                ("Network traffic spike", "MEDIUM"),
                ("New service observed", "LOW"),
            ]
        )
    ]
    route.fulfill(response=response, json=data)


def test_dashboard():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            page = register(browser, "Avery Chen", uuid4().hex + "@example.org")
            page.get_by_text("No open incidents", exact=True).wait_for()
            page.keyboard.press("/")
            page.get_by_label("Search features").fill("graph")
            page.get_by_role("dialog").get_by_role("link").click()
            page.wait_for_url("**/research")
            page.route("**/api/dashboard", example)
            page.set_viewport_size({"width": 1440, "height": 1000})
            page.goto(ORIGIN + "/dashboard")
            case = page.locator('a[href="/incidents?case=0"]')
            case.wait_for()
            page.mouse.move(1, 1)
            page.locator(".overview svg.recharts-surface").first.wait_for()
            if os.getenv("DASHBOARD_PREVIEW"):
                page.screenshot(path=Path(os.environ["DASHBOARD_PREVIEW"]))
            page.set_viewport_size({"width": 390, "height": 844})
            page.get_by_role("button", name="7 days").click()
            page.get_by_text("Rolling 24-hour", exact=False).wait_for()
            assert page.locator("main").evaluate("el=>el.scrollWidth<=el.clientWidth")
            page.get_by_label("Toggle navigation").click()
            page.get_by_label("Close menu").last.click()
            case.click()
            page.wait_for_url("**/incidents?case=0")
            page.get_by_text("Showing linked incident", exact=False).click()
            page.wait_for_url("**/incidents")
        finally:
            browser.close()


if __name__ == "__main__":
    test_dashboard()
