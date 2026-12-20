
function Card({
  title,
  subtitle,
  icon: Icon,
  badge,
  actions,
  children,
  className = "",
  headerClassName = "",
  bodyClassName = "",
  noPadding = false,
}) {
  return (
    <div
      className={`
        bg-[#111625]
        border border-slate-800/90
        rounded-xl
        relative
        transition-all duration-200
        hover:border-slate-700/80
        shadow-sm
        ${className}
      `}
    >
      {/* Header */}
      {(title || subtitle || Icon || actions || badge) && (
        <div
          className={`
            px-5 py-4 border-b border-slate-800/80
            flex items-center justify-between gap-3 flex-wrap
            ${headerClassName}
          `}
        >
          <div className="flex items-center gap-3 min-w-0">
            {Icon && (
              <div className="w-8 h-8 rounded-lg bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-300 shrink-0">
                <Icon size={17} />
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm sm:text-base font-semibold text-slate-100 tracking-tight truncate">
                    {title}
                  </h2>
                  {badge && <div>{badge}</div>}
                </div>
              )}
              {subtitle && (
                <p className="text-xs text-slate-400 mt-0.5 truncate font-sans">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}

      {/* Body */}
      <div className={`${noPadding ? "" : "p-5"} ${bodyClassName}`}>
        {children}
      </div>
    </div>
  );
}

export default Card;