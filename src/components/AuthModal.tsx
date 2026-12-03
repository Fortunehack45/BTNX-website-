import React, { useState } from "react";
import { motion } from "motion/react";
import { X, Mail, Lock, User, ArrowRight, ArrowLeft, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import BrandLogo from "./BrandLogo";
import { modalBackdropVariants, modalPanelVariants, modalItemVariants } from "../utils/motion";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AuthView = "login" | "register" | "forgot";

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const [view, setView] = useState<AuthView>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { signInWithGoogle, signUpWithEmail, signInWithEmail, resetPassword } = useAuth();

  if (!isOpen) return null;

  const switchView = (next: AuthView) => {
    setView(next);
    setErrorMsg("");
    setSuccessMsg("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsSubmitting(true);
    try {
      if (view === "forgot") {
        const target = email.trim();
        if (!target || !target.includes("@")) {
          setErrorMsg("Please enter a valid email address to reset your password.");
          setIsSubmitting(false);
          return;
        }
        await resetPassword(target);
        setSuccessMsg(
          `Password reset link sent to ${target}. Check your inbox or spam folder to set a new password.`
        );
      } else if (view === "login") {
        await signInWithEmail(email, password);
        onClose();
      } else {
        await signUpWithEmail(email, password, name);
        onClose();
      }
    } catch (error: any) {
      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found"
      ) {
        setErrorMsg(
          view === "forgot"
            ? "No account was found with that email address."
            : "Invalid email or password."
        );
      } else if (error.code === "auth/invalid-email") {
        setErrorMsg("Please enter a valid email address.");
      } else if (error.code === "auth/email-already-in-use") {
        setErrorMsg("An account with this email already exists.");
      } else if (error.code === "auth/weak-password") {
        setErrorMsg("Password should be at least 6 characters.");
      } else if (error.code === "auth/too-many-requests") {
        setErrorMsg("Too many attempts. Please wait a moment and try again.");
      } else {
        setErrorMsg(error.message || "Authentication failed. Please verify your credentials.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0B0B0C]/65 backdrop-blur-sm"
    >
      <motion.div
        variants={modalPanelVariants}
        onClick={(e) => e.stopPropagation()}
        className="cc-glass-drawer rounded-[24px] w-full max-w-md p-6 sm:p-8"
      >
        <motion.div
          variants={modalItemVariants}
          className="flex justify-between items-start mb-6 pb-4 border-b border-white/12"
        >
          <div>
            <BrandLogo className="h-6 w-auto text-[#F3F2EE] mb-3" />
            <h2 className="font-display text-3xl font-bold uppercase tracking-[-0.03em] text-[#F3F2EE]">
              {view === "login"
                ? "SIGN IN"
                : view === "register"
                ? "CREATE ACCOUNT"
                : "RESET PASSWORD"}
            </h2>
            {view === "forgot" && (
              <p className="text-xs text-white/65 mt-1">
                Enter your account email and we&apos;ll send you a reset link.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </motion.div>

        <motion.form variants={modalItemVariants} onSubmit={handleSubmit} className="space-y-3.5">
          {errorMsg && (
            <div className="border border-rose-500/40 bg-rose-950/60 text-rose-100 rounded-xl p-3 text-xs">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="border border-emerald-400/40 bg-emerald-950/60 text-emerald-100 rounded-xl p-3 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {view === "register" && (
            <div className="relative">
              <User className="absolute left-4 top-3.5 w-4 h-4 text-white/55" />
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 pl-11 pr-4 rounded-xl bg-white/8 border border-white/20 focus:border-white text-sm text-[#F3F2EE] placeholder-white/45 outline-none"
                required
              />
            </div>
          )}

          <div className="relative">
            <Mail className="absolute left-4 top-3.5 w-4 h-4 text-white/55" />
            <input
              type={view === "forgot" ? "email" : "text"}
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full h-11 pl-11 pr-4 rounded-xl bg-white/8 border border-white/20 focus:border-white text-sm text-[#F3F2EE] placeholder-white/45 outline-none"
              required
            />
          </div>

          {view !== "forgot" && (
            <div className="space-y-1.5">
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-white/55" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={view === "login" ? "current-password" : "new-password"}
                  className="w-full h-11 pl-11 pr-11 rounded-xl bg-white/8 border border-white/20 focus:border-white text-sm text-[#F3F2EE] placeholder-white/45 outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {view === "login" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchView("forgot")}
                    className="font-mono text-[11px] uppercase tracking-[0.06em] text-white/70 hover:text-[#F3F2EE] underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full cc-btn-light mt-1 disabled:opacity-60"
          >
            <span>
              {isSubmitting
                ? view === "forgot"
                  ? "SENDING RESET LINK..."
                  : "PLEASE WAIT..."
                : view === "login"
                ? "SIGN IN"
                : view === "register"
                ? "CREATE ACCOUNT"
                : "SEND RESET LINK"}
            </span>
            <span className="cc-coin">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </motion.form>

        {view !== "forgot" && (
          <motion.div variants={modalItemVariants} className="mt-4 pt-4 border-t border-white/12">
            <button
              type="button"
              onClick={async () => {
                setErrorMsg("");
                try {
                  await signInWithGoogle();
                  onClose();
                } catch (err: any) {
                  if (err.code !== "auth/popup-closed-by-user") {
                    setErrorMsg(err.message || "Google authentication failed. Please try again.");
                  }
                }
              }}
              className="w-full h-11 rounded-full border border-white/25 hover:border-white bg-white/6 font-display text-xs font-bold uppercase tracking-[0.06em] text-[#F3F2EE] transition-colors cursor-pointer flex items-center justify-center gap-2.5"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  fill="#EA4335"
                />
              </svg>
              <span>CONTINUE WITH GOOGLE</span>
            </button>
          </motion.div>
        )}

        <motion.div variants={modalItemVariants} className="mt-5 text-center text-xs text-white/70">
          {view === "forgot" ? (
            <button
              type="button"
              onClick={() => switchView("login")}
              className="inline-flex items-center gap-1.5 font-mono uppercase text-[#F3F2EE] underline underline-offset-4 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>BACK TO SIGN IN</span>
            </button>
          ) : (
            <>
              {view === "login" ? "New to BTNX?" : "Already registered?"}{" "}
              <button
                type="button"
                onClick={() => switchView(view === "login" ? "register" : "login")}
                className="font-mono uppercase text-[#F3F2EE] underline underline-offset-4 cursor-pointer ml-1"
              >
                {view === "login" ? "CREATE ACCOUNT" : "SIGN IN"}
              </button>
            </>
          )}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
