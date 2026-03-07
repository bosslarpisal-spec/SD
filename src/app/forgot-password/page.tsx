"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (res.ok) {
        router.push("/forgot-password/sent");
      } else if (res.status === 404) {
        setError("No account found with this email address.");
      } else {
        setError("Something went wrong. Please try again.");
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
          href="/login"
          className="inline-flex items-center gap-1.5 text-[0.82rem] font-semibold text-white/40 hover:text-white/70 transition-colors mb-5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Sign In
        </Link>

        {/* Icon + Heading */}
        <div className="mb-5">
          <div className="w-12 h-12 bg-[#FF7B00]/10 rounded-2xl flex items-center justify-center mb-4">
            <Mail className="w-6 h-6 text-[#FF7B00]" />
          </div>
          <h2 className="text-[1.55rem] font-extrabold text-white tracking-tight leading-snug mb-1">
            Forgot password?
          </h2>
          <p className="text-sm text-white/40">
            No worries, we&apos;ll send you a reset link.
          </p>
        </div>

        {/* Hint box */}
        <div className="bg-[#FF7B00]/10 border border-[#FF7B00]/20 rounded-xl px-4 py-3.5 mb-5">
          <p className="text-[0.83rem] font-medium text-[#FF7B00]/90 leading-relaxed">
            Enter the email address linked to your KMITL account and we&apos;ll
            send you a password reset link.
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-400 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Email */}
          <div className="mb-6">
            <label className="block text-[0.82rem] font-semibold text-white/80 mb-1.5">
              Email Address
            </label>
            <input
              className="auth-input"
              type="email"
              placeholder="you@kmitl.ac.th"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !email}
            className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        {/* Sign in link */}
        <p className="text-center mt-5 text-sm text-white/40">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-[#FF7B00] hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
