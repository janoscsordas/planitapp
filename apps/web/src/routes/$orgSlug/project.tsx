import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { createOrgSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { useActiveOrg } from "@/lib/org";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { PageHeader } from "@/components/page-header";
import { SectionBody, SectionCard, SectionFooter } from "@/components/section-card";
import { TextField } from "@/components/form-fields";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingButton } from "@/components/loading-button";

export const Route = createFileRoute("/$orgSlug/project")({
  component: OrganizationSettingsPage,
});

function OrganizationSettingsPage() {
  const { org, canManage, isOwner } = useActiveOrg();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState<"save" | "leave" | "delete" | null>(null);

  /** After leaving/deleting. Without any organization left, /projects leads to onboarding. */
  async function goElsewhere() {
    queryClient.clear();
    await navigate({ to: "/projects" });
  }

  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(createOrgSchema, formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;
    setLoading("save");
    const { error } = await authClient.organization.update({ organizationId: org.id, data });
    setLoading(null);
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült menteni a projektet"));
      return;
    }
    toast.success("Projekt mentve");
    await queryClient.invalidateQueries({ queryKey: ["organization", org.id] });
    await queryClient.invalidateQueries({ queryKey: ["organizations"] });
  }

  return (
    <div className="grid gap-6">
      <PageHeader title="Projekt" />
      <SectionCard title="Általános">
        <form onSubmit={onSave} noValidate>
          <SectionBody>
            <div className="grid max-w-md gap-5">
              <TextField label="Név" placeholder="Minta projekt" name="name" defaultValue={org.name} error={errors.name} disabled={!canManage} />
              <TextField label="URL-azonosító" placeholder="minta-projekt" name="slug" defaultValue={org.slug} error={errors.slug} disabled={!canManage} />
            </div>
          </SectionBody>
          {canManage && (
            <SectionFooter>
              <LoadingButton type="submit" loading={loading === "save"}>
                Mentés
              </LoadingButton>
            </SectionFooter>
          )}
        </form>
      </SectionCard>

      {!isOwner && (
        <SectionCard title="Kilépés a projektből" description={"Amíg újra meg nem hívnak, nem férsz hozzá a projekthez."}>
          <SectionBody>
            <ConfirmDialog
              title={`Kilépsz innen: ${org.name}?`}
              description="A visszatéréshez új meghívóra lesz szükséged."
              confirmLabel="Kilépés"
              trigger={
                <LoadingButton variant="outline" loading={loading === "leave"} className="justify-self-start">
                  Kilépés
                </LoadingButton>
              }
              onConfirm={async () => {
                setLoading("leave");
                const { error } = await authClient.organization.leave({ organizationId: org.id });
                setLoading(null);
                if (error) {
                  toast.error(errorMessage(error, "Nem sikerült kilépni a projektből"));
                  return;
                }
                toast.success(`Kiléptél innen: ${org.name}`);
                await goElsewhere();
              }}
            />
          </SectionBody>
        </SectionCard>
      )}

      {isOwner && (
        <SectionCard
          danger
          title="Projekt törlése"
          description="Véglegesen törli a projektet a tagságokkal és minden adatával együtt."
        >
          <SectionBody>
            <ConfirmDialog
              title={`Törlöd ezt a projektet: ${org.name}?`}
              description="Ez véglegesen törli a projektet a tagságokkal és minden adatával együtt. Nem vonható vissza."
              confirmLabel="Projekt törlése"
              confirmText={org.slug}
              trigger={
                <LoadingButton variant="destructive" loading={loading === "delete"} className="justify-self-start">
                  Projekt törlése
                </LoadingButton>
              }
              onConfirm={async () => {
                setLoading("delete");
                const { error } = await authClient.organization.delete({ organizationId: org.id });
                setLoading(null);
                if (error) {
                  toast.error(errorMessage(error, "Nem sikerült törölni a projektet"));
                  return;
                }
                toast.success(`Projekt törölve: ${org.name}`);
                await goElsewhere();
              }}
            />
          </SectionBody>
        </SectionCard>
      )}
    </div>
  );
}
