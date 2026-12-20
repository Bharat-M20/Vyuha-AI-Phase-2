
function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  icon: Icon,
  endIcon: EndIcon,
  className = "",
  type = "button",
  ...props
}) {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none active:scale-[0.99]";

  const variants = {
    primary:
      "bg-blue-600 hover:bg-blue-500 text-white shadow-sm border border-blue-500/60 focus:ring-blue-500",
    cyan:
      "bg-sky-600 hover:bg-sky-500 text-white shadow-sm border border-sky-500/60 focus:ring-sky-500",
    danger:
      "bg-rose-600 hover:bg-rose-500 text-white shadow-sm border border-rose-500/60 focus:ring-rose-500",
    dangerOutline:
      "bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 focus:ring-rose-500",
    success:
      "bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm border border-emerald-500/60 focus:ring-emerald-500",
    secondary:
      "bg-slate-800 hover:bg-slate-700/80 text-slate-200 border border-slate-700/80 shadow-sm focus:ring-slate-400",
    outline:
      "bg-slate-900/50 hover:bg-slate-800/70 text-slate-300 hover:text-white border border-slate-700/80 hover:border-slate-600 focus:ring-slate-400",
    ghost:
      "bg-transparent hover:bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-transparent focus:ring-slate-500",
  };

  const sizes = {
    sm: "px-2.5 py-1.5 text-xs gap-1.5",
    md: "px-3.5 py-2 text-sm gap-2",
    lg: "px-4.5 py-2.5 text-base gap-2.5",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`
        ${baseStyles}
        ${variants[variant] || variants.primary}
        ${sizes[size] || sizes.md}
        ${className}
      `}
      {...props}
    >
      {loading ? (
        <>
          <svg
            className="animate-spin -ml-0.5 mr-2 h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            />
          </svg>
          <span>Loading...</span>
        </>
      ) : (
        <>
          {Icon && <Icon className="shrink-0" size={size === "sm" ? 14 : 17} />}
          {children}
          {EndIcon && <EndIcon className="shrink-0" size={size === "sm" ? 14 : 17} />}
        </>
      )}
    </button>
  );
}

export default Button;