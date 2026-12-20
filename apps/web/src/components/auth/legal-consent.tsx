import { Link } from "@tanstack/react-router";

/**
 * Under the sign-up and sign-in forms: signing up (also with GitHub, from either page) accepts the terms.
 * The privacy policy is only acknowledged: the data isn't processed on consent (see routes/privacy.tsx).
 * The links open in a new tab, so what's typed into the form stays.
 */
export function LegalConsent({ action }: { action: "A regisztrációval" | "A folytatással" }) {
  const link = "underline underline-offset-4 hover:text-foreground";
  return (
    <p className="text-center text-xs text-pretty text-muted-foreground">
      {action} elfogadod az{" "}
      <Link to="/terms" target="_blank" className={link}>
        ÁSZF-et
      </Link>
      , és tudomásul veszed az{" "}
      <Link to="/privacy" target="_blank" className={link}>
        adatvédelmi tájékoztatót
      </Link>
      .
    </p>
  );
}
