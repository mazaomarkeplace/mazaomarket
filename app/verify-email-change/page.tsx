import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Confirm email change | Mazaomarket",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type SearchParams = {
  token?: string | string[];
  lang?: string | string[];
  status?: string | string[];
};

export default async function VerifyEmailChangePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const language = params.lang === "sw" ? "sw" : "en";
  const status = typeof params.status === "string" ? params.status : "";
  const validToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const swahili = language === "sw";

  const messages = swahili ? {
    kicker: "AKAUNTI YA MAZAOMARKET",
    title: "Thibitisha anwani yako mpya ya barua pepe",
    prompt: "Anwani ya barua pepe ya akaunti yako itabadilika baada tu ya kuthibitisha ombi hili.",
    confirm: "Thibitisha anwani ya barua pepe",
    success: "Anwani yako ya barua pepe imebadilishwa. Tumia anwani hii kuingia kwenye akaunti yako na kurejesha nenosiri.",
    invalid: "Kiungo hiki cha uthibitishaji si sahihi au muda wake umeisha. Omba kiungo kingine kupitia Wasifu Wangu.",
    used: "Anwani hii ya barua pepe tayari inatumika. Rudi kwenye Wasifu Wangu na uombe kiungo cha anwani tofauti.",
    error: "Mabadiliko ya barua pepe hayakuweza kukamilika sasa hivi. Tafadhali jaribu tena baadaye.",
    return: "Rudi Mazaomarket",
  } : {
    kicker: "MAZAOMARKET ACCOUNT",
    title: "Confirm your new email address",
    prompt: "Your account email will change only after you confirm this request.",
    confirm: "Confirm email address",
    success: "Your email address has been changed. Use this address to access your account and recover your password.",
    invalid: "This verification link is invalid or expired. Request another link from My Profile.",
    used: "This email address is already in use. Return to My Profile and request a link for a different address.",
    error: "The email change could not be completed right now. Please try again later.",
    return: "Return to Mazaomarket",
  };

  const message = status === "success" ? messages.success
    : status === "used" ? messages.used
      : status === "error" ? messages.error
        : status === "invalid" || !validToken ? messages.invalid
          : "";

  return <main className="password-reset-page">
    <section className="password-reset-card">
      <div className="dialog-kicker">{messages.kicker}</div>
      <h1>{messages.title}</h1>
      {message ? <p className={status === "success" ? "password-reset-message" : "password-reset-error"} role={status === "success" ? "status" : "alert"}>{message}</p> : <>
        <p className="dialog-copy">{messages.prompt}</p>
        <form className="form-stack" action="/api/auth/website-account/email-change/confirm" method="post">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="lang" value={language} />
          <button className="button button-dark form-submit" type="submit">{messages.confirm}</button>
        </form>
      </>}
      <Link className="button button-outline form-submit password-reset-link" href="/">{messages.return}</Link>
    </section>
  </main>;
}
