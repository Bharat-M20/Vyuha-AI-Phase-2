
function Badge({
  children,
  text,
  label,
  color = "blue",
  type,
  size = "md",
  pulse = false,
  icon: Icon,
  className = "",
}) {
  const content = children || text || label;

  const resolvedColor = (type || color || "blue").toLowerCase();

  const colorStyles = {
    red: "bg-rose-500/10 text-rose-400 border-rose-500/25",
    danger: "bg-rose-500/10 text-rose-400 border-rose-500/25",
    critical: "bg-rose-500/15 text-rose-300 border-rose-500/35 font-semibold",

    yellow: "bg-amber-500/10 text-amber-300 border-amber-500/25",
    warning: "bg-amber-500/10 text-amber-300 border-amber-500/25",

    green: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
    success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",

    cyan: "bg-sky-500/10 text-sky-400 border-sky-500/25",
    info: "bg-blue-500/10 text-blue-400 border-blue-500/25",
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/25",

    purple: "bg-violet-500/10 text-violet-300 border-violet-500/25",
    slate: "bg-slate-800/80 text-slate-300 border-slate-700/60",
    neutral: "bg-slate-800/80 text-slate-300 border-slate-700/60",
  };

  const dotColors = {
    red: "bg-rose-400",
    danger: "bg-rose-400",
    critical: "bg-rose-400",
    yellow: "bg-amber-400",
    warning: "bg-amber-400",
    green: "bg-emerald-400",
    success: "bg-emerald-400",
    cyan: "bg-sky-400",
    info: "bg-blue-400",
    blue: "bg-blue-400",
    purple: "bg-violet-400",
    slate: "bg-slate-400",
  };

  const sizeStyles = {
    xs: "text-[10px] px-1.5 py-0.5 font-medium leading-none",
    sm: "text-[11px] px-2 py-0.5 font-medium",
    md: "text-xs px-2.5 py-1 font-medium",
    lg: "text-sm px-3 py-1.5 font-semibold",
  };

  const currentStyle = colorStyles[resolvedColor] || colorStyles.blue;
  const currentDot = dotColors[resolvedColor] || dotColors.blue;

  return (
    <span
      className={`
        inline-flex items-center gap-1.5 rounded-md border
        tracking-tight transition-colors select-none
        ${sizeStyles[size] || sizeStyles.md}
        ${currentStyle}
        ${className}
      `}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${currentDot}`} />
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${currentDot}`} />
        </span>
      )}
      {Icon && <Icon className="text-current shrink-0" size={size === "sm" ? 11 : 13} />}
      <span className="truncate">{content}</span>
    </span>
  );
}

export default Badge;