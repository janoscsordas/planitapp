import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { emailSchema } from "@planit/shared";
import { authClient, type Session } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { SectionBody, SectionCard, SectionFooter } from "@/components/section-card";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert, type Status } from "@/components/status-alert";

export function EmailCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(z.object({ newEmail: emailSchema }), formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    if (data.newEmail === session.user.email) {
      setErrors({ newEmail: "Már most is ez az e-mail-címed" });
      return;
    }
    setLoading(true);
    const { error } = await authClient.changeEmail({
      newEmail: data.newEmail,
      callbackURL: "/email-verified?next=/settings",
    });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült módosítani az e-mail-címet"));
      return;
    }
    form.reset();
    setStatus({
      tone: "info",
      text: session.user.emailVerified
        ? `Jóváhagyó linket küldtünk a jelenlegi címedre (${session.user.email}). Miután jóváhagytad, megerősítő linket küldünk az új címre (${data.newEmail}).`
        : `Megerősítő linket küldtünk ide: ${data.newEmail}`,
    });
  }

  return (
    <SectionCard
      title="E-mail-cím"
      description={
        <>
          Jelenlegi: <strong className="font-medium text-foreground">{session.user.email}</strong>{" "}
          {session.user.emailVerified ? "· megerősítve" : "· nincs megerősítve"}
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
            <TextField label="Új e-mail-cím" placeholder="nev@pelda.hu" name="newEmail" type="email" autoComplete="email" error={errors.newEmail} />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading}>
            E-mail-cím módosítása
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}
