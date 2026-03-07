import Link from "next/link";
import { MailCheck, ArrowLeft } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";

export default function ForgotPasswordSentPage() {
  return (
    <AuthLayout>
      <div className="auth-card text-center">
        {/* Icon */}
        <div className="w-16 h-16 bg-[#FF7B00]/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <MailCheck className="w-8 h-8 text-[#FF7B00]" />
        </div>

        {/* Heading */}
        <h2 className="text-[1.5rem] font-extrabold text-white tracking-tight mb-2.5">
          Check your email
        </h2>
        <p className="text-sm text-white/40 leading-relaxed mb-6">
          Please wait approximately 3 minutes while the system sends a password
          reset link to your email address.
        </p>

        {/* Info box */}
        <div className="bg-[#FF7B00]/10 border border-[#FF7B00]/20 rounded-xl px-4 py-4 mb-7 text-left">
          <ul className="flex flex-col gap-2.5">
            {[
              "Check your inbox for a message from KMITL.",
              "If you don't receive the email, check your spam or junk folder.",
              "The reset link will expire after 1 hour.",
            ].map((text, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#FF7B00]/20 text-[#FF7B00] text-[0.65rem] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="text-[0.83rem] font-medium text-white/60 leading-snug pt-0.5">
                  {text}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Back to login */}
        <Link
          href="/login"
          className="btn-primary flex items-center justify-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
