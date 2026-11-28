import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export interface SelectOption {
  value: string;
  label: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  prefix?: string;
  ariaLabel?: string;
  className?: string;
  size?: "sm" | "md";
  pill?: boolean;
}

export default function CustomSelect({
  value,
  onChange,
  options,
  prefix,
  ariaLabel,
  className = "",
  size = "md",
  pill = false,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) setFilterText("");
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, filterText]);

  const heightClass =
    size === "sm"
      ? "min-h-[34px] h-8.5 px-3 text-[11px]"
      : "min-h-[42px] px-4 text-[11.5px]";

  const radiusClass = pill ? "rounded-full" : "rounded-xl";
  const showSearch = options.length > 12;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel || prefix || "Select option"}
        className={`w-full ${heightClass} ${radiusClass} bg-transparent border flex items-center justify-between gap-2.5 font-mono uppercase tracking-[0.04em] text-[#0B0B0C] dark:text-[#F3F2EE] transition-colors cursor-pointer ${
          isOpen
            ? "border-[#0B0B0C] dark:border-[#F3F2EE]"
            : "border-[#0B0B0C]/45 dark:border-white/25 hover:border-[#0B0B0C] dark:hover:border-[#F3F2EE]"
        }`}
      >
        <span className="truncate">
          {prefix && <span className="opacity-60 mr-1.5">{prefix}:</span>}
          <span>{selectedOption?.label}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            initial={{ opacity: 0, y: 4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 mt-1.5 rounded-2xl cc-capsule-dark p-1.5 z-50 min-w-[200px]"
          >
            {showSearch && (
              <div className="px-2 pt-1 pb-1.5 border-b border-white/12 mb-1">
                <div className="flex items-center gap-2 px-2.5 h-9 rounded-xl bg-white/8 border border-white/12">
                  <Search className="w-3.5 h-3.5 text-white/55 shrink-0" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter state..."
                    className="w-full bg-transparent text-xs font-mono text-[#F3F2EE] placeholder-white/45 outline-none"
                  />
                </div>
              </div>
            )}

            <div className="max-h-60 overflow-y-auto space-y-0.5">
              {filteredOptions.length > 0 ? (
                filteredOptions.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full min-h-[38px] px-3 py-2 text-left font-mono text-[11px] uppercase tracking-[0.04em] rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-white/18 text-[#F3F2EE] font-semibold"
                          : "text-white/80 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#FFCF00] shrink-0" />}
                    </button>
                  );
                })
              ) : (
                <p className="px-3 py-4 text-center font-mono text-[11px] text-white/55">
                  No match found
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
