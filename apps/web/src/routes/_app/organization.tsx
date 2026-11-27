import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createOrgSchema } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { useActiveOrg } from "@/lib/org";
import { validate, formValues, type FieldErrors } from "@/lib/form";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export const Route = createFileRoute("/_app/organization")({
  component: OrganizationSettingsPage,
});

function OrganizationSettingsPage() {
  const { org, canManage, isOwner } = useActiveOrg();
  const { queryClient } = Route.useRouteContext();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState<"save" | "leave" | "delete" | null>(null);

  /** After leaving/deleting, the layout guard picks another org or sends the user to onboarding. */
  async function goElsewhere() {
    queryClient.clear();
    await navigate({ to: "/dashboard" });
  }

  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(createOrgSchema, formValues(e.currentTarget));
    setErrors(errors ?? {});
    if (!data) return;
    setLoading("save");
    const { error } = await authClient.organization.update({ organizationId: org.id, data });
    setLoading(null);
    setStatus(error ? { tone: "error", text: error.message ?? "Could not save" } : { tone: "success", text: "Saved" });
    await queryClient.invalidateQueries({ queryKey: ["organization", org.id] });
    await queryClient.invalidateQueries({ queryKey: ["organizations"] });
  }

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Organization</h1>
      {status && <Alert tone={status.tone}>{status.text}</Alert>}

      <Card>
        <CardHeader title="General" />
        <form onSubmit={onSave} noValidate className="grid max-w-md gap-4">
          <Field label="Name" name="name" defaultValue={org.name} error={errors.name} disabled={!canManage} />
          <Field label="URL slug" name="slug" defaultValue={org.slug} error={errors.slug} disabled={!canManage} />
          {canManage && (
            <Button type="submit" loading={loading === "save"} className="justify-self-start">
              Save
            </Button>
          )}
        </form>
      </Card>

      {!isOwner && (
        <Card>
          <CardHeader title="Leave organization" description={`You'll lose access to ${org.name} until you're invited again.`} />
          <Button
            variant="secondary"
            loading={loading === "leave"}
            onClick={async () => {
              if (!confirm(`Leave ${org.name}?`)) return;
              setLoading("leave");
              const { error } = await authClient.organization.leave({ organizationId: org.id });
              setLoading(null);
              if (error) setStatus({ tone: "error", text: error.message ?? "Could not leave" });
              else await goElsewhere();
            }}
          >
            Leave {org.name}
          </Button>
        </Card>
      )}

      {isOwner && (
        <Card className="border-red-200">
          <CardHeader title="Delete organization" description="Permanently deletes the organization, its members and all of its data." />
          <Button
            variant="danger"
            loading={loading === "delete"}
            onClick={async () => {
              if (prompt(`Type "${org.slug}" to delete ${org.name}`) !== org.slug) return;
              setLoading("delete");
              const { error } = await authClient.organization.delete({ organizationId: org.id });
              setLoading(null);
              if (error) setStatus({ tone: "error", text: error.message ?? "Could not delete" });
              else await goElsewhere();
            }}
          >
            Delete {org.name}
          </Button>
        </Card>
      )}
    </div>
  );
}
