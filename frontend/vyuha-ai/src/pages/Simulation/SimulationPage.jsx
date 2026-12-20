import { useCallback, useEffect, useState } from "react";
import {
  MdSecurity,
  MdRefresh,
  MdWarningAmber,
  MdWifiTethering,
  MdCheckCircle,
  MdLockOpen,
  MdTerminal,
  MdPlayArrow,
} from "react-icons/md";
import { FaUserShield, FaSkullCrossbones } from "react-icons/fa";
import CommandCenterLayout from "../../layouts/CommandCenterLayout";
import SectionHeader from "../../components/common/SectionHeader";
import Badge from "../../components/common/Badge";
import Button from "../../components/common/Button";
import { useAuth } from "../../hooks/useAuth";

const API_BASE = "/api";

function SimulationPage() {
  const { token, role } = useAuth();

  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [selectedAttack, setSelectedAttack] = useState("bruteforce");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [running, setRunning] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [terminalLogs, setTerminalLogs] = useState([]);

  const getHeaders = () => ({
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  });

  const fetchUsers = useCallback(async () => {
    if (!token) return;
    try {
      setLoadingUsers(true);
      setError("");
      const response = await fetch(`${API_BASE}/simulation/users`, {
        headers: { Authorization: "Bearer " + token },
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to load test accounts");
      }
      setUsers(data.users || []);
      if (data.users?.length > 0) {
        setSelectedUser(id=>id || data.users[0]._id);
      }
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoadingUsers(false);
    }
  }, [token]);

  useEffect(() => {
    if (role !== "viewer") {
      fetchUsers();
    }
  }, [fetchUsers, role]);

  const addLog = (text) => {
    const timestamp = new Date().toLocaleTimeString();
    setTerminalLogs((prev) => [...prev, `[${timestamp}] ${text}`]);
  };

  const resetAccount = async () => {
    if (!selectedUser || resetting) return;
    try {
      setResetting(true);
      setError("");
      setResult(null);
      addLog(`Initiating account state reset for user ID: ${selectedUser}`);

      const response = await fetch(`${API_BASE}/simulation/reset-user`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ targetUserId: selectedUser }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Unable to reset account");
      }

      setResult({
        type: "reset",
        message: "Test account restored to nominal ACTIVE state.",
        data: data.result,
      });
      addLog("Account reset successful: 0 failed login attempts, status UNLOCKED.");
      await fetchUsers();
    } catch (err) {
      console.error(err);
      setError(err.message);
      addLog(`ERROR: ${err.message}`);
    } finally {
      setResetting(false);
    }
  };

  const runSimulation = async () => {
    if (!selectedUser || running) return;
    try {
      setRunning(true);
      setError("");
      setResult(null);
      addLog(`Preparing attack vector payload: ${selectedAttack.toUpperCase()}`);

      let endpoint = "";
      if (selectedAttack === "bruteforce") {
        endpoint = "/simulation/bruteforce";
        addLog("Simulating rapid credential stuffing attempts...");
      } else if (selectedAttack === "port-scan") {
        endpoint = "/simulation/port-scan";
        addLog("Generating synthetic port activity…");
      }

      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ targetUserId: selectedUser }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Simulation failed");
      }

      setResult({
        type: "attack",
        message: "Simulation complete",
        data: data.result,
      });

      addLog(`Synthetic alert and incident recorded in the lab.`);
      await fetchUsers();
    } catch (err) {
      console.error(err);
      setError(err.message);
      addLog(`SIMULATION FAILED: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  if (role === "viewer") {
    return (
      <CommandCenterLayout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <div className="text-center p-8 rounded-xl bg-[#111625] border border-slate-800 max-w-md">
            <MdSecurity size={44} className="mx-auto text-rose-400 mb-2.5" />
            <h1 className="text-xl font-bold text-slate-100">
              Access Restricted
            </h1>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              The Threat Simulation Lab requires Administrator security privileges.
            </p>
          </div>
        </div>
      </CommandCenterLayout>
    );
  }

  const currentUser = users.find((user) => user._id === selectedUser);

  return (
    <CommandCenterLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <SectionHeader
          tag="Testing Lab"
          title="Threat Simulation Lab"
          subtitle="Controlled environment to trigger synthetic attack vectors and validate automated containment policies."
          actions={
            <Badge
              text="Simulation Active"
              color="yellow"
              size="xs"
            />
          }
        />

        {/* Info Banner */}
        <div className="p-4 rounded-xl bg-blue-950/20 border border-blue-500/20 flex items-start gap-3">
          <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">
            <MdSecurity size={18} />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-semibold text-slate-200">
              Controlled Synthetic Range
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              These scenarios generate synthetic attack vectors inside Vyuha Security to validate real-time ML anomaly classifiers, automated alerts, and incident containment policies safely without external network impact.
            </p>
          </div>
        </div>

        {/* Simulation Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Target Account Management */}
          <div className="xl:col-span-2 bg-[#111625] rounded-xl p-5 sm:p-6 border border-slate-800 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                  <FaUserShield size={18} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-100">
                    Target User Account
                  </h3>
                  <p className="text-xs text-slate-400">
                    Only the synthetic lab account is affected. No live traffic is sent.
                  </p>
                </div>
              </div>

              <button
                onClick={fetchUsers}
                disabled={loadingUsers}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                title="Refresh users"
              >
                <MdRefresh
                  size={18}
                  className={loadingUsers ? "animate-spin" : ""}
                />
              </button>
            </div>

            {/* User Select Dropdown */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Target User
              </label>
              <select
                value={selectedUser}
                onChange={(e) => {
                  setSelectedUser(e.target.value);
                  setResult(null);
                  setError("");
                }}
                className="w-full bg-slate-900/80 border border-slate-755 rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 outline-none focus:border-blue-500 transition"
              >
                {users.length === 0 && (
                  <option value="">
                    {loadingUsers ? "Loading users..." : "No test accounts available"}
                  </option>
                )}
                {users.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} — {u.email} ({u.role?.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            {/* Current Target Telemetry */}
            {currentUser && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block uppercase">
                    Account Name
                  </span>
                  <span className="font-semibold text-slate-100 text-xs sm:text-sm mt-0.5 block truncate">
                    {currentUser.name}
                  </span>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block uppercase">
                    Lockout Status
                  </span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        currentUser.status === "locked"
                          ? "bg-rose-400"
                          : "bg-emerald-400"
                      }`}
                    />
                    <span
                      className={`font-semibold capitalize ${
                        currentUser.status === "locked"
                          ? "text-rose-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {currentUser.status || "Active"}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block uppercase">
                    Failed Attempts
                  </span>
                  <span
                    className={`font-bold text-sm mt-0.5 block ${
                      (currentUser.failedLoginAttempts || 0) >= 3
                        ? "text-rose-400"
                        : "text-slate-100"
                    }`}
                  >
                    {currentUser.failedLoginAttempts ?? 0}
                  </span>
                </div>
              </div>
            )}

            {/* Reset Button */}
            <Button
              variant="outline"
              size="md"
              className="w-full text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10 hover:border-emerald-500/50"
              icon={MdLockOpen}
              loading={resetting}
              disabled={!selectedUser}
              onClick={resetAccount}
            >
              Reset Test Account (Unlock &amp; Clear Failed Attempts)
            </Button>
          </div>

          {/* Attack Scenario Selector */}
          <div className="bg-[#111625] rounded-xl p-5 sm:p-6 border border-slate-800 flex flex-col justify-between space-y-4 shadow-sm">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-100">
                Attack Scenario
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Select the attack vector to execute in this test
              </p>

              <div className="space-y-2.5 mt-4">
                {/* Brute Force */}
                <button
                  type="button"
                  onClick={() => setSelectedAttack("bruteforce")}
                  className={`
                    w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer
                    ${
                      selectedAttack === "bruteforce"
                        ? "border-rose-500/40 bg-rose-950/20 shadow-xs"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }
                  `}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded-md bg-rose-500/10 text-rose-400 border border-rose-500/20 shrink-0 mt-0.5">
                      <FaSkullCrossbones size={15} />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-100">
                        Brute-Force Attack
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Triggers high-frequency failed auth to test automated lockout.
                      </p>
                    </div>
                  </div>
                </button>

                {/* Port Scan */}
                <button
                  type="button"
                  onClick={() => setSelectedAttack("port-scan")}
                  className={`
                    w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer
                    ${
                      selectedAttack === "port-scan"
                        ? "border-amber-500/40 bg-amber-950/20 shadow-xs"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }
                  `}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0 mt-0.5">
                      <MdWifiTethering size={16} />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-100">
                        Port Scan Reconnaissance
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Simulates distributed probe packets to test anomaly heuristics.
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Launch Attack Button */}
            <Button
              variant="primary"
              size="lg"
              className="w-full mt-4"
              icon={MdPlayArrow}
              loading={running}
              disabled={!selectedUser}
              onClick={runSimulation}
            >
              {running ? "Simulating Attack..." : "Launch Simulation"}
            </Button>
          </div>
        </div>

        {/* Live Execution Terminal */}
        <div className="bg-[#111625] rounded-xl p-4.5 border border-slate-800 space-y-2.5 font-mono text-xs shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2 text-slate-200 font-semibold">
              <MdTerminal size={17} className="text-blue-400" />
              <span>Simulation Execution Log</span>
            </div>
            <span className="text-[10px] text-slate-500">READY</span>
          </div>

          <div className="bg-[#0b0f19] p-3.5 rounded-lg border border-slate-800 h-36 overflow-y-auto space-y-1 text-slate-300">
            {terminalLogs.length === 0 ? (
              <p className="text-slate-500">
                Simulation engine ready. Select a target account and click "Launch Simulation".
              </p>
            ) : (
              terminalLogs.map((log, i) => (
                <p key={i} className="leading-relaxed">
                  <span className="text-blue-400">{">"}</span> {log}
                </p>
              ))
            )}
          </div>
        </div>

        {/* Success / Error Banners */}
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-2.5">
            <MdWarningAmber size={18} className="text-rose-400 shrink-0" />
            <span>Simulation error: {error}</span>
          </div>
        )}

        {result && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 flex items-start gap-3">
            <MdCheckCircle size={20} className="text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h4 className="font-semibold text-slate-100 text-xs sm:text-sm">
                {result.message}
              </h4>
              <p className="text-xs text-emerald-400/90 font-mono">
                The ML engine detected the pattern, flagged an alert, and updated the Command Center in real-time.
              </p>
            </div>
          </div>
        )}
      </div>
    </CommandCenterLayout>
  );
}

export default SimulationPage;
