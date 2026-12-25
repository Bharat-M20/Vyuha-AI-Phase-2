import { reconcile } from "../modules/simulation/services/exercises.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import mongoose from "mongoose";
import { io as connect } from "socket.io-client";
import app from "../app.js";
import { attachSockets } from "../services/socketService.js";

test(
  "five teammates and a separate organization share MongoDB safely",
  { timeout: 120000 },
  async (t) => {
    process.env.JWT_SECRET = randomUUID();
    const dbName = "vyuha_test_" + randomUUID().replaceAll("-", "");
    await mongoose.connect(
      process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017",
      { dbName, serverSelectionTimeoutMS: 4000 },
    );
    const server = createServer(app);
    const io = attachSockets(server);
    const clients = [];
    t.after(async () => {
      clients.forEach((s) => s.disconnect());
      await io.close();
      if (mongoose.connection.name === dbName)
        await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    async function request(
      path,
      token,
      body,
      status = 200,
      method = body ? "POST" : "GET",
    ) {
      const r = await fetch(url + "/api/" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      });
      const data = await r.text();
      if (status)
        assert.equal(r.status, status, path + " " + data.slice(0, 100));
      return status ? data && JSON.parse(data) : r.status;
    }
    const credentials = (i) => ({
      email: i + "@example.org",
      password: "test-password-123",
    });
    const register = (i, inviteCode) =>
      request(
        "auth/register",
        null,
        {
          ...credentials(i),
          name: "Member " + i,
          organization: "Lab",
          role: "admin",
          inviteCode,
        },
        201,
      );
    const login = (i) => request("auth/login", null, credentials(i));
    await register(0);
    await register(5);
    const admin = await login(0);
    await Promise.all(
      [1, 2, 3, 4].map(async (i) => {
        const role = i === 1 ? "analyst" : "viewer";
        const { code } = await request(
          "auth/invite",
          admin.token,
          { email: credentials(i).email, role },
          201,
        );
        await request(
          "auth/register",
          null,
          { ...credentials(9), name: "Wrong", inviteCode: code },
          400,
        );
        const { user } = await register(i, code);
        assert.equal(user.role, role);
        assert.equal(user.organizationId, admin.user.organizationId);
      }),
    );
    const users = [admin, ...(await Promise.all([1, 2, 3, 4, 5].map(login)))];
    const [owner, analyst, viewer, , , other] = users.map((u) => u.token);
    const reference = "dashboard/benchmark?source=reference";
    await request(reference, null, undefined, 401);
    await request(reference, viewer, undefined, 403);
    await request("dashboard/benchmark?source=unknown", owner, undefined, 400);
    const benchmark = await request(reference, analyst);
    assert.equal(benchmark.dataset, "unsw-nb15");
    assert.equal(benchmark.trainRows, 175341);
    assert.equal(benchmark.testRows + benchmark.excludedOverlap, 82332);
    assert.equal(benchmark.models.length, 6);
    for (const model of benchmark.models) {
      assert.equal(
        model.confusion.flat().reduce((a, b) => a + b),
        benchmark.testRows,
      );
      assert.equal(model.operatingPoints[9].threshold, 0.5);
    }
    assert.equal(benchmark.models.filter((m) => m.explanation).length, 3);
    function socket(token) {
      const s = connect(url, {
        auth: { token },
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
      });
      clients.push(s);
      return s;
    }
    await Promise.all(users.map((u) => once(socket(u.token), "connect")));
    await once(socket("invalid"), "connect_error");
    const team = await request("auth/team", owner);
    assert.equal(team.members.filter((m) => m.online).length, 5);
    await request("auth/invite", analyst, {}, 403);
    await request("ai-analyst/chat", null, {}, 401);
    const target = { targetUserId: admin.user.organizationId };
    await request("simulation/port-scan", viewer, target, 403);
    await request("simulation/port-scan", other, target, 404);
    const leaked = [];
    clients[5].onAny((event) => leaked.push(event));
    const events = clients.slice(0, 5).map((s) => once(s, "incident:created"));
    const { result } = await request("simulation/port-scan", analyst, target);
    for (const [record] of await Promise.all(events)) {
      assert.equal(record._id, result.incident._id);
      assert.equal(record.isSimulated, true);
    }
    const item = "incidents/" + result.incident._id;
    const path = item + "/resolve";
    const assignment = { assigneeId: users[1].user.id, version: 0 };
    await request(
      item,
      owner,
      { ...assignment, assigneeId: users[5].user.id },
      400,
      "PATCH",
    );
    await request(item, viewer, assignment, 403, "PATCH");
    await request(item, owner, assignment, 200, "PATCH");
    await request(item, analyst, assignment, 409, "PATCH");
    await Promise.all(
      [owner, analyst].map((token, i) =>
        request(item, token, { note: "Evidence " + i }, 200, "PATCH"),
      ),
    );
    assert.equal(
      (await request("incidents", viewer)).incidents[0].notes.length,
      2,
    );
    await request(path, other, {}, 404, "PUT");
    await request(path, viewer, {}, 403, "PUT");
    const statuses = await Promise.all(
      [owner, analyst].map((token) => request(path, token, {}, 0, "PUT")),
    );
    assert.deepEqual(statuses.sort(), [200, 409]);
    const summary = await request("dashboard", viewer);
    assert.equal(summary.analytics.incidentStatus.RESOLVED, 0);
    assert.equal(summary.statistics.labAlerts, 1);
    assert.deepEqual(summary.analytics.queue, []);
    assert.equal(
      summary.analytics.history.reduce((sum, b) => sum + b.total, 0),
      summary.statistics.totalLogs,
    );
    assert.equal(
      (await request("incidents", viewer)).incidents[0].status,
      "RESOLVED",
    );
    assert.equal((await request("dashboard", other)).statistics.totalAlerts, 0);
    assert.equal((await request("alerts", other)).alerts.length, 0);
    assert.equal((await request("incidents", other)).incidents.length, 0);
    // A simulation always targets a lab identity in the operator's organization.
    const lab = () => request("simulation/users", analyst);
    const member = { targetUserId: users[2].user.id };
    const secondMember = { targetUserId: users[3].user.id };
    const initial = await lab();
    assert.equal(initial.users[0]._id, target.targetUserId);
    assert.deepEqual(
      initial.users.slice(1).map((u) => u.email),
      users.slice(0, 5).map((u) => u.user.email),
    );
    assert.equal(initial.scenarios.length, 9);
    await request("simulation/users", viewer, undefined, 403);
    await request("simulation/validation", viewer, undefined, 403);
    const validation = await request("simulation/validation", owner);
    const vector = Object.fromEntries(
      validation.features.map((f, i) => [f, validation.example[i]]),
    );
    await request("simulation/classify", viewer, vector, 403);
    await request(
      "simulation/classify",
      owner,
      { ...vector, label: "DDoS" },
      400,
    );
    const scored = await request("simulation/classify", analyst, vector);
    assert.equal(scored.version, validation.version);
    assert.equal(scored.outputs.length, 6);
    await request("simulation/reset-user", viewer, member, 403);
    await request("simulation/bruteforce", other, member, 404);
    await request("simulation/reset-user", other, member, 404);
    await request("simulation/bruteforce", owner, { targetUserId: null }, 404);
    await request("simulation/unknown", owner, member, 404);
    const updates = clients.slice(0, 5).map((s) => once(s, "activity:created"));
    const attempts = await Promise.all(
      [owner, analyst].map((token) =>
        request("simulation/bruteforce", token, member, 0),
      ),
    );
    assert.deepEqual(attempts.sort(), [200, 409]);
    for (const [event] of await Promise.all(updates)) {
      assert.equal(event.simulationTargetId, member.targetUserId);
      assert.equal(event.isSimulated, true);
    }
    const state = (data, who) =>
      data.users.find((u) => u._id === who.targetUserId);
    const locked = await lab();
    assert.equal(state(locked, member).failedLoginAttempts, 5);
    assert.equal(state(locked, secondMember).status, "active");
    assert.equal(state(locked, target).status, "active");
    // The real member can still use their existing token and sign in again.
    await request("auth/profile", viewer);
    await login(2);
    for (const scenario of initial.scenarios.filter(
      (s) => s.id !== "bruteforce",
    )) {
      const { result } = await request(
        "simulation/" + scenario.id,
        analyst,
        member,
      );
      assert.equal(result.targetUser.status, "locked");
      for (const record of [result.alert, result.incident]) {
        assert.equal(record.isSimulated, true);
        assert.equal(record.simulationTargetId, member.targetUserId);
        assert.equal(record.userId, users[1].user.id);
        assert.ok(record.description.includes(users[2].user.email));
      }
    }
    await request("simulation/bruteforce", owner, secondMember);
    await request("simulation/reset-user", analyst, member);
    const after = await lab();
    assert.equal(state(after, member).failedLoginAttempts, 0);
    assert.equal(state(after, secondMember).status, "locked");
    assert.equal(after.history[0].action, "TEST_ACCOUNT_RESET");
    assert.equal((await request("simulation/users", other)).history.length, 0);
    assert.equal((await request("dashboard", viewer)).statistics.labAlerts, 11);
    assert.equal((await request("dashboard", viewer)).metrics.autoBlocked, 0);
    const runs = async (token) =>
      (await request("simulation/runs", token)).runs;
    assert.equal((await runs(other)).length, 0);
    const mine = await runs(viewer);
    assert.equal(mine.length, 9);
    assert.ok(mine.every((r) => r.simulationTargetId === member.targetUserId));
    const ddos = mine.find((r) => r.exercise.plan.id === "ddos");
    const runPath = "simulation/runs/" + ddos._id;
    await request("simulation/ddos", owner, member, 409);
    assert.equal((await request(runPath + "/check", viewer)).offered, 12450);
    await request(runPath + "/check", other, undefined, 404);
    await request(runPath, viewer, { action: "stop", revision: 0 }, 403);
    await request(runPath, other, { action: "recover", revision: 0 }, 404);
    await request(
      runPath,
      analyst,
      { action: "acknowledge", revision: 0 },
      403,
    );
    const changed = once(clients[0], "exercise:changed");
    await request(runPath, viewer, { action: "acknowledge", revision: 0 }, 204);
    await changed;
    await request(runPath, viewer, { action: "acknowledge", revision: 1 }, 409);
    await request(runPath, owner, { action: "standard", revision: 0 }, 409);
    const competing = await Promise.all(
      [owner, analyst].map((token) =>
        request(runPath, token, { action: "alternate", revision: 1 }, 0),
      ),
    );
    assert.deepEqual(competing.sort(), [204, 409]);
    await request(runPath, analyst, { action: "recover", revision: 2 }, 204);
    const active = (await runs(viewer)).find((r) => r._id === ddos._id);
    assert.equal(active.exercise.phase, "Recovering");
    assert.equal(active.exercise.control, ddos.exercise.plan.alternate);
    await request(runPath, owner, { action: "stop", revision: 3 }, 204);
    assert.equal(
      (await runs(viewer)).find((r) => r._id === ddos._id).exercise.phase,
      "Stopped",
    );
    assert.equal(
      (await request("alerts", viewer)).alerts.find(
        (a) => a._id === ddos.exercise.alertId,
      ).status,
      "RESOLVED",
    );
    await reconcile(Date.now() + 180000);
    assert.equal(state(await lab(), secondMember).status, "active");
    assert.ok((await runs(owner)).every((r) => !r.exercise.active));
    assert.ok(
      (await request("alerts", owner)).alerts
        .filter((a) => a.isSimulated)
        .every((a) => a.status === "RESOLVED"),
    );
    await request("auth/profile", viewer);
    const records = [
      {
        uid: "C001",
        ts: 1700000000,
        "id.orig_h": "192.0.2.3",
        "id.resp_h": "192.0.2.7",
      },
      {
        event_type: "alert",
        timestamp: "2026-01-01T00:00:00Z",
        src_ip: "192.0.2.1",
        dest_ip: "192.0.2.2",
        alert: { signature: "Test sensor signal", severity: 1 },
      },
    ];
    await request("events", viewer, records, 403);
    await request("events", owner, [records[0], {}], 400);
    assert.equal((await request("events", analyst, records)).imported, 2);
    assert.equal((await request("events", analyst, records)).duplicates, 2);
    assert.equal((await request("events", other)).events.length, 0);
    const updatedDashboard = await request("dashboard", owner);
    assert.equal(updatedDashboard.metrics.activeThreats, 1);
    assert.ok(updatedDashboard.analytics.queue.length);
    assert.deepEqual((await request("dashboard", other)).analytics.queue, []);
    const flow = {
      ...records[0],
      uid: "scored",
      proto: "tcp",
      duration: 0.01,
      orig_pkts: 1,
      resp_pkts: 0,
      orig_ip_bytes: 56,
      resp_ip_bytes: 0,
      assessment: { risk: 0, review: false },
    };
    const imported = await request("events", analyst, [flow, flow]);
    assert.deepEqual(imported, {
      imported: 1,
      duplicates: 1,
      scored: 1,
      flagged: 1,
    });
    const feed = await request("events", viewer);
    assert.equal(feed.model.version, "flow-v1");
    const flagged = feed.events.find((event) => event.assessment.review);
    assert.equal(flagged.assessment.risk, 100);
    assert.equal(flagged.assessment.label, "Backdoor");
    assert.equal(
      feed.events.find((e) => e.source === "Suricata").incidentStatus,
      "OPEN",
    );
    const unscored = feed.events.find(
      (e) => e.source === "Zeek" && e.assessment.reason,
    );
    await request("events/" + unscored._id + "/incident", owner, {}, 409);
    const escalate = "events/" + flagged._id + "/incident";
    await request(escalate, viewer, {}, 403);
    await request(escalate, other, {}, 404);
    const escalationStatuses = await Promise.all(
      [owner, analyst].map((token) => request(escalate, token, {}, 0)),
    );
    assert.deepEqual(escalationStatuses.sort(), [201, 409]);
    const linked = (await request("incidents", viewer)).incidents.filter(
      (i) => i.sensorEventId === flagged._id,
    );
    assert.equal(linked.length, 1);
    assert.deepEqual(linked[0].assessment, flagged.assessment);
    assert.equal((await request("events", other)).events.length, 0);
    assert.deepEqual(leaked, []);
    await request("events/collector", analyst, {}, 403);
    const { key } = await request("events/collector", owner, {}, 201);
    await request("events/collector", owner, {}, 409);
    await request("events", key, undefined, 401);
    await request("ingest", owner, {}, 401);
    await request("ingest", key, { heartbeat: true }, 204);
    assert.ok((await request("events/collector", viewer)).collector.lastSeen);
    assert.equal((await request("events/collector", other)).collector, null);
    const batch = [0, 1, 2, 3, 4].map((i) => ({
      ...flow,
      uid: "port-" + i,
      ts: 1700000600 + i,
      "id.resp_p": 8000 + i,
      duration: 3,
      orig_pkts: 8,
      resp_pkts: 10,
      orig_ip_bytes: 345,
      resp_ip_bytes: 4073,
    }));
    assert.equal((await request("ingest", key, batch.reverse())).flagged, 1);
    assert.equal((await request("ingest", key, batch)).duplicates, 5);
    const finding = (await request("events", viewer)).events.find(
      (e) => e.port === 8004,
    );
    assert.equal(finding.assessment.findings[0].technique, "T1046");
    assert.equal(finding.streamed, true);
    const { incident: correlated } = await request(
      "events/" + finding._id + "/incident",
      analyst,
      {},
      201,
    );
    const report = "incidents/" + correlated._id + "/report";
    await request(report, other, undefined, 404);
    const pathToFeedback = "events/" + finding._id + "/feedback";
    const review = { label: "Normal", version: 0 };
    await request(pathToFeedback, viewer, review, 403, "PUT");
    await request(pathToFeedback, other, review, 409, "PUT");
    await request(
      pathToFeedback,
      analyst,
      { ...review, label: "=1+2" },
      400,
      "PUT",
    );
    await request(pathToFeedback, analyst, review, 200, "PUT");
    await request(pathToFeedback, owner, review, 409, "PUT");
    await request("events/feedback.csv", analyst, undefined, 403);
    await request("events/feedback.csv", other, undefined, 404);
    async function download(path, token) {
      const response = await fetch(url + "/api/" + path, {
        headers: { Authorization: "Bearer " + token },
      });
      assert.equal(response.status, 200);
      return response.text();
    }
    const text = await download(report, viewer);
    assert.match(text, /T1046/);
    assert.match(text, /Connection port-0/);
    assert.match(text, /Latest analyst label · Normal/);
    const csv = await download("events/feedback.csv", owner);
    assert.equal(
      csv,
      "proto,dur,spkts,dpkts,sbytes,dbytes,attack_cat\ntcp,3,8,10,345,4073,Normal\n",
    );
    await request("events/collector", owner, undefined, 204, "DELETE");
    await request("ingest", key, batch, 401);
    assert.deepEqual(leaked, []);
    await request("research/graph", viewer, undefined, 403);
    await request("research/results", null, undefined, 401);
    const demo = await request("research/graph?source=lab", analyst);
    assert.equal(demo.lab, true);
    assert.equal(demo.ranked.length, 3);
    const before = await request("research/graph?source=lab&count=2", analyst);
    assert.equal(before.explanation, undefined);
    assert.equal(before.actual, undefined);
    const snapshot = "research/graph?event=" + finding._id;
    const evidence = await request(snapshot, analyst);
    assert.equal(evidence.focus.flow.effects.length, 6);
    assert.equal(evidence.lab, false);
    await request(snapshot, other, undefined, 404);
    const observation = {
      source: "case",
      target: "server",
      sourceType: "user",
      targetType: "host",
      kind: "authenticates",
      at: 1700010000,
      risk: 0.5,
    };
    await request("research/observations", analyst, [observation], 201);
    const cowrie = {
      eventid: "cowrie.session.connect",
      src_ip: "192.0.2.5",
      timestamp: "2023-11-14T17:00:00Z",
    };
    await request("research/observations", analyst, [cowrie], 400);
    await request(
      "research/observations?source=isolated",
      analyst,
      [cowrie],
      201,
    );
    const isolated = await request("research/graph?source=isolated", analyst);
    assert.equal(isolated.edges.length, 1);
    assert.equal(isolated.edges[0].kind, "decoy");
    assert.equal(
      (await request("research/graph?source=isolated", other)).edges.length,
      0,
    );
    const data = await request("research/graph", analyst);
    assert.ok(!data.edges.some((e) => e.kind === "decoy"));
    assert.ok(data.nodes.some((n) => n.id === "user/case"));
    assert.equal((await request("research/graph", other)).nodes.length, 0);
    const intel = {
      type: "bundle",
      objects: [
        {
          type: "indicator",
          pattern_type: "stix",
          pattern: "[ipv4-addr:value = '192.0.2.3']",
          valid_from: "2023-11-13T12:00:00Z",
          labels: ["malicious"],
          confidence: 85,
        },
      ],
    };
    await request("research/intelligence", analyst, intel, 403, "PUT");
    await request("research/intelligence", owner, intel, 200, "PUT");
    assert.equal(
      (await request("research/intelligence", analyst)).items.length,
      1,
    );
    assert.equal(
      (await request("research/intelligence", other)).items.length,
      0,
    );
    const disconnect = once(clients[2], "disconnect");
    await request(
      "auth/team/" + users[2].user.id,
      owner,
      { role: "viewer", status: "suspended" },
      204,
      "PATCH",
    );
    await disconnect;
    await request("auth/profile", viewer, undefined, 401);
    await request("dashboard/benchmark", users[3].token, undefined, 403);
    const extra = await login(0);
    const { sessions } = await request("auth/sessions", owner);
    const second = sessions.find((s) => !s.current);
    await request(
      "auth/sessions/" + second._id,
      other,
      undefined,
      404,
      "DELETE",
    );
    await request(
      "auth/sessions/" + second._id,
      owner,
      undefined,
      204,
      "DELETE",
    );
    await request("auth/profile", extra.token, undefined, 401);
    await request("auth/logout", owner, {}, 204);
    await request("auth/profile", owner, undefined, 401);
    assert.equal(
      (await request("incidents", (await login(0)).token)).incidents.find(
        (i) => i._id === result.incident._id,
      ).status,
      "RESOLVED",
    );
  },
);
