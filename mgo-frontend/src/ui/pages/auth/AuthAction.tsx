import { Link, Navigate, useSearchParams } from "react-router-dom";

import { AuthLayout } from "../../Components/AuthLayout";
import { LockIcon } from "../../Components/Icons";

/**
 * Firebase action handler.
 *
 * Firebase's email links look like
 * `/__/auth/action?mode=resetPassword&oobCode=…&apiKey=…&lang=en`.
 * When that path is served by this app (Firebase Hosting rewrite, or the email
 * template's "custom action URL" points here), forward the one-time code to the
 * reset page, which posts it to `POST /identity/reset-password`.
 */
export default function AuthAction() {
  const [params] = useSearchParams();

  const mode = params.get("mode");
  const code = params.get("oobCode") ?? params.get("oob_code");
  const email = params.get("email");

  if (mode === "resetPassword" && code) {
    const query = new URLSearchParams({ oobCode: code });
    if (email) query.set("email", email);

    return <Navigate to={`/reset-password?${query.toString()}`} replace />;
  }

  return (
    <AuthLayout
      footer={
        <>
          <LockIcon className="h-3.5 w-3.5 text-brand-500" />
          Links expire after a short time and can only be used once.
        </>
      }
    >
      <h1 className="text-[24px] font-semibold tracking-tight text-ink-900 sm:text-[26px]">
        This link can&rsquo;t be used
      </h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-500">
        The link may have expired, already been used, or belongs to another
        Firebase project. Request a fresh one and open the newest email.
      </p>

      <div className="mt-6 space-y-3">
        <Link
          to="/forgot-password"
          className="flex h-11 w-full items-center justify-center rounded-lg bg-brand-500 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          Request a new link
        </Link>

        <Link
          to="/signin"
          className="flex h-11 w-full items-center justify-center rounded-lg border border-line bg-white text-[14px] font-medium text-ink-900 transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
