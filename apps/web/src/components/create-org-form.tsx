import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createOrgSchema, slugify } from "@planit/shared";
import { authClient } from "@/lib/auth-client";
import { validate, type FieldErrors } from "@/lib/form";
import { refreshAuth } from "@/lib/session";
import { errorMessage } from "@/lib/utils";
import { FieldGroup } from "@/components/ui/field";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

/** Creates an organization and opens it. */
export function CreateOrgForm() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(createOrgSchema, { name, slug });
    setErrors(errors ?? {});
    if (!data) return;

    setLoading(true);
    setFormError(null);
    // Creating an organization also makes it the session's active organization.
    const { error } = await authClient.organization.create(data);
    setLoading(false);
    if (error) {
      setFormError(errorMessage(error, "Nem sikerült létrehozni a szervezetet"));
      return;
    }
    await refreshAuth(queryClient);
    await navigate({ to: "/dashboard" });
    toast.success(`Szervezet létrehozva: ${data.name}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup className="gap-5">
        {formError && <StatusAlert>{formError}</StatusAlert>}
        <TextField
          label="Név"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(slugify(e.target.value));
          }}
          error={errors.name}
          placeholder="Minta Kft."
          autoFocus
        />
        <TextField
          label="URL-azonosító"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          error={errors.slug}
          placeholder="minta"
        />
        <LoadingButton type="submit" loading={loading}>
          Szervezet létrehozása
        </LoadingButton>
      </FieldGroup>
    </form>
  );
}
