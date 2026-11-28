import { motion, AnimatePresence } from "motion/react";
import { Check, X, AlertCircle } from "lucide-react";

export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface NotificationProps {
  toasts: Toast[];
  onClose: (id: string) => void;
}

export default function Notification({ toasts, onClose }: NotificationProps) {
  return (
    <div className="fixed bottom-20 sm:bottom-20 inset-x-4 sm:inset-x-auto sm:right-5 z-[75] flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, transition: { duration: 0.15 } }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-2xl backdrop-blur-2xl shadow-xl border ${
              toast.type === "error"
                ? "bg-[#2A1215]/92 border-rose-500/40 text-rose-100"
                : "cc-glass-drawer"
            }`}
          >
            <div className="shrink-0">
              {toast.type === "success" && <Check className="w-4 h-4 text-[#FFCF00]" />}
              {toast.type === "error" && <AlertCircle className="w-4 h-4 text-rose-400" />}
              {toast.type === "info" && <AlertCircle className="w-4 h-4 text-white/75" />}
            </div>

            <div className="flex-1 text-xs leading-snug font-medium">{toast.message}</div>

            <button
              onClick={() => onClose(toast.id)}
              className="shrink-0 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
