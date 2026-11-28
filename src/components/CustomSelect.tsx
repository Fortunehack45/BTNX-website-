import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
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

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  const heightClass =
    size === "sm"
      ? "min-h-[34px] h-8.5 px-3 text-[11px]"
      : "min-h-[42px] px-4 text-[11.5px]";

  const radiusClass = pill ? "rounded-full" : "rounded-md";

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
            className="absolute left-0 right-0 mt-1.5 rounded-2xl cc-glass-drawer p-1.5 z-50 max-h-60 overflow-y-auto space-y-0.5 min-w-[190px]"
          >
            {options.map((opt) => {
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
                      ? "bg-white/16 text-[#F3F2EE] font-semibold"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#FFCF00] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
