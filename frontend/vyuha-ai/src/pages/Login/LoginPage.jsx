import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  MdEmail,
  MdLock,
  MdVisibility,
  MdVisibilityOff,
  MdError,
  MdCheckCircle,
  MdArrowForward,
} from "react-icons/md";
import { FaShieldAlt } from "react-icons/fa";
import api from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import Button from "../../components/common/Button";

function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    if (e) e.preventDefault();

    if (!email || !password) {
      setErrorMessage("Please enter your registered email and password.");
      return;
    }

    try {
      setLoading(true);
      setErrorMessage("");
      const response = await api.post("/auth/login", {
        email,
        password,
      });

      login(response.data.token, response.data.user);

      setEmail("");
      setPassword("");

      navigate("/dashboard");
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Authentication failed. Please verify credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col lg:flex-row select-none">
      {/* Left Brand Showcase Section */}
      <div className="relative z-10 hidden lg:flex w-1/2 flex-col justify-between p-12 xl:p-16 border-r border-slate-800 bg-[#0e1322]">
        {/* Brand Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-sm">
            <FaShieldAlt size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-100 tracking-tight">
                Vyuha Security
              </h1>
              <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 bg-slate-800 text-slate-400 rounded border border-slate-700">
                SOC
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous Threat Detection Platform
            </p>
          </div>
        </div>

        {/* Center Mission Pitch */}
        <div className="space-y-6 max-w-lg my-auto py-8">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
            <span>SOC Telemetry & Automated Containment</span>
          </div>

          <h2 className="text-3xl xl:text-4xl font-bold text-slate-100 tracking-tight leading-tight">
            Next-generation threat detection & incident response
          </h2>

          <p className="text-sm text-slate-400 leading-relaxed">
            Review sensor alerts, assign incidents and share investigation notes with your security team.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-slate-300">
            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
              <MdCheckCircle className="text-blue-400" size={17} />
              <span>Multi-Stage ML Classifiers</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
              <MdCheckCircle className="text-emerald-400" size={17} />
              <span>Automated IP Lockdown</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
              <MdCheckCircle className="text-violet-400" size={17} />
              <span>Security Copilot Assistant</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-2.5">
              <MdCheckCircle className="text-amber-400" size={17} />
              <span>Attack Simulation Lab</span>
            </div>
          </div>
        </div>

        {/* Footer SOC Status Indicator */}
        <div className="flex items-center justify-between text-xs text-slate-400 pt-6 border-t border-slate-800">
          <span>Enterprise Security Platform</span>
          <span className="text-emerald-400 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            All Detection Engines Online
          </span>
        </div>
      </div>

      {/* Right Login Form Container */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-[#111625] rounded-2xl p-7 sm:p-9 border border-slate-800 shadow-xl">
          {/* Card Header */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">
                Sign in to console
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter your credentials to access the SOC operations platform
              </p>
            </div>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4 mt-5">
            {/* Email Field */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Email address
              </label>
              <div className="flex items-center rounded-lg border border-slate-750 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
                <MdEmail className="text-slate-400 shrink-0" size={17} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                  className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Password
              </label>
              <div className="flex items-center rounded-lg border border-slate-750 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
                <MdLock className="text-slate-400 shrink-0" size={17} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-slate-400 hover:text-slate-200 transition p-1"
                >
                  {showPassword ? (
                    <MdVisibilityOff size={16} />
                  ) : (
                    <MdVisibility size={16} />
                  )}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2">
                <MdError size={16} className="text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="w-full mt-4"
              loading={loading}
              endIcon={MdArrowForward}
            >
              Sign In
            </Button>
          </form>

          {/* Register Link */}
          <div className="text-center mt-5 text-xs text-slate-400">
            Need an account?{" "}
            <Link
              to="/register"
              className="text-blue-400 hover:text-blue-300 font-medium underline"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;