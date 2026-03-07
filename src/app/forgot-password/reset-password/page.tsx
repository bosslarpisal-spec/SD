import Link from "next/link";
import { CheckCircle } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";

export default function ResetPasswordSuccessPage() {
  return (
    <AuthLayout>
      <div className="auth-card text-center">
        {/* Success icon */}
        <div className="w-16 h-16 bg-[#FF7B00]/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <CheckCircle className="w-8 h-8 text-[#FF7B00]" />
        </div>

        {/* Heading */}
        <h2 className="text-[1.5rem] font-extrabold text-white tracking-tight mb-2.5">
          Password reset!
        </h2>
        <p className="text-sm text-white/40 leading-relaxed mb-7">
          Your password has been successfully reset.
          <br />
          You can now sign in using your new password.
        </p>

        {/* Steps */}
        <ul className="text-left mb-7 flex flex-col gap-3">
          {[
            "Your old password is no longer valid.",
            "Use your new password to access your account.",
            "If you didn't make this change, contact support immediately.",
          ].map((text, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#FF7B00]/10 text-[#FF7B00] text-[0.7rem] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <span className="text-[0.83rem] font-medium text-white/50 leading-snug pt-0.5">
                {text}
              </span>
            </li>
          ))}
        </ul>

        {/* Back to login */}
        <Link href="/login" className="btn-primary block">
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
