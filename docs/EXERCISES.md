# Running a team exercise

Use this with a Phase 2 administrator or analyst and a teammate in the same organization. Exercises create simulated incidents and alerts only. Real credentials, roles, network traffic, files and application performance are unchanged. Control counts and timings are simulated. [Evaluator mode](EVALUATION.md) adds measured predictions on held-out records.

## Try DDoS in two browsers

1. Sign in as the operator. Open **Explore → Threat simulation**.
2. Open the viewer's account in a separate browser profile or private window and leave the dashboard open. Make sure the two accounts have different email addresses.
3. On the operator screen select the viewer's **email**. The demo account has no browser. Select **DDoS** and **Launch Simulation**.
4. The viewer should see a **Simulation** notice above the current page with service degradation, availability and traffic. Select **Check lab service** and **Acknowledge exercise**. The operator should see the acknowledgment. The main operational dashboard excludes lab metrics.
5. On the operator card choose a strategy and select **Mitigate**. Select **Investigate case** to open the filtered incident list. Use **Inspect Details** to review evidence, assign an investigator or add notes. Return to Threat simulation to control recovery.
6. Select **Start recovery**, or let the schedule run. The affected viewer sees the service return to normal. Finished notices remain visible for one minute and can be dismissed. Open **Exercise history and performance** for replay and **Download report** for the incident, timeline, times, response and notes.

The launcher and response controls are available to analysts and admins. A target can reply only for their own exercise. Viewers have no operator controls. The existing team-wide alerts, incident records and investigation reports remain shared within the organization. Only the targeted member gets the personal exercise banner. Operators targeted while in Threat simulation can reply on the monitor.

## What changes in the lab

| Scenario | Practice effect | Default containment |
|---|---|---|
| Brute force | Five failed attempts, locked practice sign-in and verification prompt | Hold the lab lock and request a practice identity check |
| DDoS | Availability begins at 6% with 12,450 requests/s, rises to 89% with the default cap and returns to 100% after recovery | Rate limit and filter simulated traffic |
| Port scan | Unusual connection history | Block simulated source |
| Suspicious login | Restricted practice session and identity prompt | Revoke the unfamiliar lab session |
| SQL injection indicators | Rejected sample form | Filter flagged lab requests |
| Insider threat indicators | Restricted sample project | Restrict simulated project access |
| Abnormal data transfer | Paused sample transfer | Suspend simulated transfer |
| Phishing | Unverified sample in inbox | Move message to quarantine |
| Malware | Flagged file in the lab inventory | Quarantine file |

**Test service** and **Test control** request a fresh check of the server-side lab state. Acknowledgments and yes/no replies are recorded in the shared timeline. No one should enter a password or verification code for an exercise. Verification does not override containment.

## Timing and controls

- By default, the server marks containment after 15 seconds, begins recovery after 60 seconds and restores the lab at 120 seconds from detection. Stored deadlines let the server catch up after a restart. Browser clocks interpolate the display and never close a case.
- **Mitigate** applies the selected control once. Standard and alternate strategies start recovery within 15 or 20 seconds respectively, with up to another 30 seconds for restoration. A manual intervention never extends the existing deadline.
- **Start recovery** starts a recovery lasting up to 15 seconds. **Restore & resolve** restores immediately. Resolving an active exercise through Incidents does the same. **Emergency stop** ends the exercise without counting it as a successful completion. These terminal actions close the linked incident and lab alert.
- **Reset lab state** clears only a selected brute-force lock and keeps its incident open for follow-up notes. A reset ends that exercise and closes its alert. Legacy locks can also be reset. Previously created incidents have no exercise timeline and do not start automatically.
- Run multiple exercises against different members, or different scenarios for one member. Only one active copy of each scenario per target is allowed. Stale concurrent actions return a conflict and refresh the display.
- An offline viewer can rejoin during an exercise. Socket notifications refresh the current page. There is a 30-second polling fallback. No emails or operating-system push notifications are sent.

## Evidence and outcomes

The investigation guide contains preset synthetic risk, suggested MITRE ATT&CK mappings and scenario-specific checks. The optional **Ask AI for recovery checks** action uses the existing Gemini integration when GEMINI_API_KEY is configured in the app environment. It submits generic scenario text with a fixed training question. It does not include the target, replies or investigation notes. Suggestions are advisory. The default workflow works without an AI key.

Metrics cover the 30 most recently ended exercises. Mean detection, containment and recovery times measure elapsed time from launch for runs that reached each milestone. Detection includes only lab initialization. Completion is the fraction restored, excluding stops and resets from the numerator. Time saved compares manually accelerated restorations against the fixed two-minute baseline. These metrics describe the simulation and cannot establish the effectiveness of real security controls.

## Validation

Run backend tests with TEST_MONGO_URI set to a disposable MongoDB. With a disposable web build running and Playwright installed, run `python tests/exercise_browser.py` from the repository root. Set TEST_PORT and CHROMIUM_PATH when needed. EXERCISE_PREVIEW optionally captures the viewer's screen. The test creates a temporary organization and users. It checks cross-browser notifications, refresh, mitigation, timed restoration, report download, verification and emergency stop.
