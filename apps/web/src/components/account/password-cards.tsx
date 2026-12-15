import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { PASSWORD_MIN_LENGTH, passwordSchema } from "@planit/shared";
import { authClient, type Session } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { SectionBody, SectionCard, SectionFooter } from "@/components/section-card";
import { PasswordField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert, type Status } from "@/components/status-alert";

const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Add meg a jelenlegi jelszavad"), newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: "A két jelszó nem egyezik" });

export function ChangePasswordCard() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(changePasswordSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;
    setLoading(true);
    const { error } = await authClient.changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
      revokeOtherSessions: true,
    });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült módosítani a jelszót"));
      return;
    }
    form.reset();
    toast.success("Jelszó módosítva", { description: "A többi eszközödön kijelentkeztettünk." });
  }

  return (
    <SectionCard title="Jelszó">
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            <PasswordField label="Jelenlegi jelszó" name="currentPassword" autoComplete="current-password" error={errors.currentPassword} />
            <PasswordField
              label="Új jelszó"
              name="newPassword"
              autoComplete="new-password"
              error={errors.newPassword}
              hint={`Legalább ${PASSWORD_MIN_LENGTH} karakter`}
            />
            <PasswordField label="Új jelszó még egyszer" name="confirm" autoComplete="new-password" error={errors.confirm} />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading}>
            Jelszó módosítása
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}

/** GitHub-only users have no password; a reset link lets them add one. */
export function SetPasswordCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard title="Jelszó" description="GitHub-fiókkal jelentkezel be. Állíts be jelszót, hogy e-mail-címmel is be tudj lépni.">
      <SectionBody>
        {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
        <LoadingButton
          variant="outline"
          loading={loading}
          className="justify-self-start"
          onClick={async () => {
            setLoading(true);
            const { error } = await authClient.requestPasswordReset({ email: session.user.email, redirectTo: "/reset-password" });
            setLoading(false);
            if (error) toast.error(errorMessage(error, "Nem sikerült elküldeni az e-mailt"));
            else setStatus({ tone: "info", text: `Elküldtük a jelszó beállításához szükséges linket ide: ${session.user.email}` });
          }}
        >
          Jelszóbeállító link kérése
        </LoadingButton>
      </SectionBody>
    </SectionCard>
  );
}
