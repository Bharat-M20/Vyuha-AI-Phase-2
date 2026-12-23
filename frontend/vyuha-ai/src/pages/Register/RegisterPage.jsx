import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  MdEmail,
  MdLock,
  MdPerson,
  MdVisibility,
  MdVisibilityOff,
  MdError,
  MdCheckCircle,
  MdArrowForward,
} from "react-icons/md";
import { FaShieldAlt } from "react-icons/fa";
import api from "../../services/api";
import Button from "../../components/common/Button";

function RegisterPage() {
  const navigate = useNavigate();

  const [joining,setJoining] = useState(null);
  const [organization,setOrganization] = useState("");
  const [inviteCode,setInviteCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const calculatePasswordStrength = (pass) => {
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 10) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;
    return score;
  };

  const strength = calculatePasswordStrength(password);

  const handleRegister = async (e) => {
    if (e) e.preventDefault();

    if (joining === null) return;
    if (!name || !email || !password || !confirmPassword) {
      setError("Please fill out all registration fields.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please verify.");
      return;
    }

    if (password.length < 10) {
      setError("Password must contain at least 10 characters.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      await api.post("/auth/register", {
        name,
        email,
        password,
        ...(joining ? {inviteCode} : {organization}),
      });

      setSuccess("Account created successfully! Redirecting to sign in...");

      setTimeout(() => {
        navigate("/login");
      }, 1200);
    } catch (err) {
      setError(
        err.response?.data?.message || "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0b0f19] text-slate-100 flex flex-col lg:flex-row select-none">
      {/* Left Brand Showcase Section */}
      <div className="relative z-10 hidden lg:flex w-1/2 flex-col justify-between p-12 xl:p-16 border-r border-slate-800 bg-[#0e1322]">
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
              Threat Detection & Response
            </p>
          </div>
        </div>

        <div className="space-y-6 max-w-lg my-auto py-8">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Operator Enrollment</span>
          </div>

          <h2 className="text-3xl xl:text-4xl font-bold text-slate-100 tracking-tight leading-tight">
            Join your organization's security operations center
          </h2>

          <p className="text-sm text-slate-400 leading-relaxed">
            Start a new team or join an existing one to monitor alerts and investigate incidents together.
          </p>

          <div className="space-y-3 pt-2 text-xs text-slate-300">
            <div className="flex items-center gap-3">
              <MdCheckCircle className="text-blue-400 shrink-0" size={17} />
              <span>Bcrypt cryptographic password hashing</span>
            </div>
            <div className="flex items-center gap-3">
              <MdCheckCircle className="text-emerald-400 shrink-0" size={17} />
              <span>Role-Based Access Control (Admin / Analyst / Viewer)</span>
            </div>
            <div className="flex items-center gap-3">
              <MdCheckCircle className="text-violet-400 shrink-0" size={17} />
              <span>Automated session audit logging</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 pt-6 border-t border-slate-800">
          <span>Enterprise Security Platform</span>
          <span className="text-slate-400">Secure Enrollment</span>
        </div>
      </div>

      {/* Right Register Form Container */}
      <div className="relative z-10 flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md bg-[#111625] rounded-2xl p-7 sm:p-9 border border-slate-800 shadow-xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight">
                Create account
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Joining an existing team? Choose Join with code. Only the first person should create the organization.
              </p>
            </div>
          </div>

          <form onSubmit={handleRegister} className="space-y-4 mt-6">
            <div className="flex rounded-xl bg-slate-900 p-1">
              {["Create organization","Join with code"].map((text,i)=>
                <button type="button" key={text} aria-pressed={joining===Boolean(i)}
                  disabled={loading || Boolean(success)} onClick={()=>{setJoining(Boolean(i));setError("");}}
                  className={"flex-1 rounded-lg py-2 text-sm "+(joining===Boolean(i)?"bg-blue-600 text-white":"text-slate-400")}>{text}</button>)}
            </div>
            {joining !== null && <>
            <label className="block text-xs text-slate-300">
              {joining?"Invitation code":"Organization name"}
              <input required maxLength={80} className="w-full mt-1.5 p-3 text-sm bg-slate-900 border border-slate-700 rounded-lg"
                value={joining?inviteCode:organization} onChange={e=>(joining?setInviteCode:setOrganization)(e.target.value)}/>
            </label>
            <p className="text-xs text-slate-400">{joining?"Use the invited email. Your code sets your Analyst or Viewer role.":"You will be an admin of a separate team, even if the name already exists."}</p>
            {/* Full Name */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Full name
              </label>
              <div className="flex items-center rounded-lg border border-slate-755 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
                <MdPerson className="text-slate-400 shrink-0" size={17} />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  required
                  className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
            </div>

            {/* Email Field */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Email address
              </label>
              <div className="flex items-center rounded-lg border border-slate-755 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
                <MdEmail className="text-slate-400 shrink-0" size={17} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@company.com"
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
              <div className="flex items-center rounded-lg border border-slate-755 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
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

              {/* Password Strength Meter */}
              {password && (
                <div className="mt-2 flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((level) => (
                    <div
                      key={level}
                      className={`h-1 flex-1 rounded-full transition-all ${
                        strength >= level
                          ? strength <= 2
                            ? "bg-rose-500"
                            : strength <= 4
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                          : "bg-slate-800"
                      }`}
                    />
                  ))}
                  <span className="text-[10px] text-slate-400 ml-1">
                    {strength <= 2
                      ? "Weak"
                      : strength <= 4
                      ? "Good"
                      : "Strong"}
                  </span>
                </div>
              )}
            </div>

            {/* Confirm Password Field */}
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Confirm password
              </label>
              <div className="flex items-center rounded-lg border border-slate-755 bg-slate-900/80 px-3 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 transition">
                <MdLock className="text-slate-400 shrink-0" size={17} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-transparent px-2.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
            </div>

            {/* Error / Success Feedback */}
            {error && (
              <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2">
                <MdError size={16} className="text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs flex items-center gap-2">
                <MdCheckCircle size={16} className="text-emerald-400 shrink-0" />
                <span>{success}</span>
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
              {joining ? "Join team with invitation" : "Create new team as admin"}
            </Button>
            </>}
          </form>

          {/* Login Link */}
          <div className="text-center mt-5 text-xs text-slate-400">
            Already have an account?{" "}
            <Link
              to="/login"
              className="text-blue-400 hover:text-blue-300 font-medium underline"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;