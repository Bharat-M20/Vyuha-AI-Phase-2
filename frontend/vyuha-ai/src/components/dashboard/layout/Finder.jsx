import { useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MdSearch, MdClose } from "react-icons/md";
import { availableFeatures } from "./features";
import { useAuth } from "../../../hooks/useAuth";

export default function Finder() {
  const dialog = useRef(null);
  const [query, setQuery] = useState("");
  const { role } = useAuth();
  const matches = availableFeatures(role).filter((f) =>
    (f.name + " " + f.help + " " + f.group)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    function shortcut(e) {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.target.closest("input,textarea,select,[contenteditable]") &&
        !document.querySelector('dialog[open],[role="dialog"]')
      ) {
        e.preventDefault();
        dialog.current.showModal();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <>
      <button
        aria-label="Find a feature"
        onClick={() => dialog.current.showModal()}
        className="flex items-center gap-2 text-sm text-slate-400 p-2 sm:px-3 rounded-lg border border-slate-700/70 bg-slate-950/30 hover:text-white"
      >
        <MdSearch size={18} />
        <span className="hidden md:inline">Find a feature</span>
        <kbd className="hidden lg:block ml-8 border border-slate-700 px-1.5 text-xs rounded">
          /
        </kbd>
      </button>
      <dialog
        ref={dialog}
        onClose={() => setQuery("")}
        className="m-auto w-[min(92vw,510px)] rounded-2xl bg-[#111b2d] text-white border border-slate-700 backdrop:bg-black/60"
        aria-label="Feature guide"
      >
        <div className="flex items-center gap-3 p-4 border-b border-slate-700">
          <MdSearch size={22} />
          <input
            autoFocus
            aria-label="Search features"
            placeholder="Try evidence, reports or team"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 min-w-0 bg-transparent"
          />
          <button
            aria-label="Close guide"
            onClick={() => dialog.current.close()}
          >
            <MdClose size={20} />
          </button>
        </div>
        <div className="p-2 max-h-[60vh] overflow-auto">
          {matches.map(({ path, name, help, icon: Icon }) => (
            <Link
              key={path}
              to={path}
              onClick={() => dialog.current.close()}
              className="flex items-center gap-4 p-3 rounded-lg hover:bg-slate-800"
            >
              <Icon size={21} className="text-sky-400 shrink-0" />
              <div className="text-sm font-medium">
                {name}
                <p className="text-slate-400 text-xs mt-1">{help}</p>
              </div>
            </Link>
          ))}
          {!matches.length && (
            <p className="p-4">No match. Try a different task.</p>
          )}
        </div>
      </dialog>
    </>
  );
}
