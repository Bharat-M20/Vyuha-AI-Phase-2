# Finding your way around Vyuha AI

Use **Find a feature** or press **/** outside a text field. Search by task, such as “evidence”, “graph” or “members”. Only destinations available to your role appear.

| Goal | Where to start | What to check |
|---|---|---|
| Decide what to investigate first | Dashboard → Open incidents | Up to five open cases, ordered by severity and then newest first. Select a row to filter the incident list. |
| Review alerts | Alerts | Priority means open and medium or high severity. The severity chart includes resolved alerts too. |
| Check a suspicious connection | Sensor events | Compare the sensor measurements with the model assessment. Analysts and admins can open graph evidence. |
| Understand recent changes | Activity timeline | The chart counts logged actions. Failed actions are a subset. A spike alone does not establish an attack. |
| Understand a prediction | Research lab → Experiments | Open the results guide. Check recall alongside precision and read the dataset limitations. |
| Practice a response | Threat simulation | The overview excludes simulations. The expandable feeds include them. |
| Check who can help | Team | Review roles and availability. |

The chart shows the current hour and 23 prior hours, or seven consecutive 24-hour groups ending with the current hour. The current interval is incomplete. Other overview totals cover the workspace history or current state independently of the chart window. The refresh timestamp records the latest successful dashboard request.

## Design references

- [Microsoft Power BI dashboard guidance](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips) informed the placement of summary measures above detail and the use of a single overview with links to deeper workflows.
- [Microsoft Defender incident queue guidance](https://learn.microsoft.com/en-us/defender-xdr/incident-queue) informed the focused incident list. Vyuha uses explicit severity and time ordering.
- [W3C guidance on use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) informed the visible severity labels, counts and status text.

## Browser check

Run `python tests/dashboard_browser.py` with a disposable database, a running web build and Python Playwright. Set TEST_PORT and CHROMIUM_PATH for local overrides. The test registers a temporary team and substitutes example dashboard data inside the test browser only. Set DASHBOARD_PREVIEW to a PNG path to capture the example.
