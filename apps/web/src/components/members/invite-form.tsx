import { useState } from "react";
import { toast } from "sonner";
import { FREE_MEMBER_LIMIT, INVITABLE_ROLES, inviteMemberSchema, roleLabel } from "@planit/shared";
import { errorMessage } from "@/lib/utils";
import { authClient } from "@/lib/auth-client";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { SelectField, TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { SectionBody, SectionCard } from "@/components/section-card";
import { StatusAlert } from "@/components/status-alert";
import { useRefreshOrg } from "./shared";

const roleOptions = INVITABLE_ROLES.map((r) => ({ value: r, label: roleLabel(r) }));

/** `invitesLeft`: room under FREE_MEMBER_LIMIT, counting pending invitations. */
export function InviteForm({ organizationId, invitesLeft, full }: { organizationId: string; invitesLeft: number; full: boolean }) {
  const refresh = useRefreshOrg();
  const [errors, setErrors] = useState<FieldErrors>({});
  // Bumped to remount the role select after a successful invite: form.reset() can't reset it.
  const [formKey, setFormKey] = useState(0);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const { data, errors } = validate(inviteMemberSchema, formValues(form));
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    const { error } = await authClient.organization.inviteMember({ ...data, organizationId });
    setLoading(false);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült elküldeni a meghívót"));
      return;
    }
    form.reset();
    setFormKey((k) => k + 1);
    toast.success(`Meghívó elküldve: ${data.email}`);
    await refresh();
  }

  return (
    <SectionCard
      title="Tagok meghívása"
      description={`E-mailben kapnak egy linket a csatlakozáshoz. A meghívó 48 óráig érvényes.${invitesLeft > 0 ? ` Még ${invitesLeft} főt hívhatsz meg.` : ""}`}
    >
      <SectionBody>
        {invitesLeft === 0 ? (
          <StatusAlert tone="info">
            {full
              ? `A projekt betelt: az ingyenes csomagban legfeljebb ${FREE_MEMBER_LIMIT} tagja lehet, a tulajdonossal együtt. Új taghoz előbb távolíts el valakit.`
              : `A függő meghívókkal együtt elérted a ${FREE_MEMBER_LIMIT} fős létszámot. Újabb meghíváshoz vonj vissza egy meghívót, vagy várd meg, amíg lejár.`}
          </StatusAlert>
        ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
            <TextField label="E-mail-cím" name="email" type="email" placeholder="kollega@ceg.hu" error={errors.email} />
            <SelectField key={formKey} label="Szerepkör" name="role" options={roleOptions} defaultValue="member" />
            <LoadingButton type="submit" loading={loading} className="sm:mt-7">
              Meghívó küldése
            </LoadingButton>
          </div>
        </form>
        )}
      </SectionBody>
    </SectionCard>
  );
}
