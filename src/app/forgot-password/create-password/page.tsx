"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Eye, EyeOff, ArrowLeft } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import PasswordStrength from "@/components/PasswordStrength";

const REQUIREMENTS = [
  { label: "At least 8 characters", test: (pw: string) => pw.length >= 8 },
  { label: "One uppercase letter",   test: (pw: string) => /[A-Z]/.test(pw) },
  { label: "One number",             test: (pw: string) => /\d/.test(pw) },
];

function CreatePasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm]   = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm]   = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const router     = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const mismatch = confirm.length > 0 && password !== confirm;
  const allMet   = REQUIREMENTS.every((r) => r.test(password)) && password === confirm && confirm.length > 0;

  if (!token) {
    return (
      <AuthLayout>
        <div className="auth-card text-center">
          <div className="w-14 h-14 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <Lock className="w-7 h-7 text-red-400" />
          </div>
          <h2 className="text-[1.4rem] font-extrabold text-white tracking-tight mb-2">
            Invalid reset link
          </h2>
          <p className="text-sm text-white/40 mb-6">
            This password reset link is invalid or has expired.
            Please request a new one.
          </p>
          <Link href="/forgot-password" className="btn-primary block">
            Request New Link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allMet) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      if (res.ok) {
        router.push("/forgot-password/reset-password");
      } else {
        setError("This link has expired or is invalid. Please request a new one.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-card">
        {/* Back */}
        <Link
          href="/forgot-password"
          className="inline-flex items-center gap-1.5 text-[0.82rem] font-semibold text-white/40 hover:text-white/70 transition-colors mb-5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </Link>

        {/* Heading */}
        <div className="mb-7">
          <h2 className="text-[1.55rem] font-extrabold text-white tracking-tight leading-snug mb-1">
            Create new password
          </h2>
          <p className="text-sm text-white/40">
            Make it strong and memorable.
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-400 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* New Password */}
          <div className="mb-4">
            <label className="block text-[0.82rem] font-semibold text-white/80 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 w-4 h-4 pointer-events-none" />
              <input
                className="auth-input pl-10 pr-10"
                type={showPassword ? "text" : "password"}
                placeholder="Enter new password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/60"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <PasswordStrength password={password} />

            {/* Requirements */}
            {password.length > 0 && (
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {REQUIREMENTS.map((req) => {
                  const met = req.test(password);
                  return (
                    <li key={req.label} className="flex items-center gap-2">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-200"
                        style={{ background: met ? "#22c55e" : "#4b5563" }}
                      />
                      <span
                        className="text-[0.78rem] font-medium transition-colors duration-200"
                        style={{ color: met ? "#22c55e" : "#6b7280" }}
                      >
                        {req.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Confirm Password */}
          <div className="mb-7">
            <label className="block text-[0.82rem] font-semibold text-white/80 mb-1.5">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 w-4 h-4 pointer-events-none" />
              <input
                className={`auth-input pl-10 pr-10 ${mismatch ? "border-red-500/50" : ""}`}
                type={showConfirm ? "text" : "password"}
                placeholder="Confirm your new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/60"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mismatch && (
              <p className="text-xs font-medium text-red-400 mt-1.5">
                Passwords don&apos;t match
              </p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!allMet || loading}
          >
            {loading ? "Resetting..." : "Reset Password"}
          </button>
        </form>
      </div>
    </AuthLayout>
  );
}

export default function CreatePasswordPage() {
  return (
    <Suspense fallback={null}>
      <CreatePasswordForm />
    </Suspense>
  );
}
