import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { profileSetupSchema } from "@planit/shared";
import { authClient, type Session } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { useUsernameCheck } from "@/lib/use-username-check";
import { validate, type FieldErrors } from "@/lib/form";
import { SectionBody, SectionCard, SectionFooter } from "@/components/section-card";
import { TextField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { AvatarPicker } from "@/components/user-avatar";

export function ProfileCard({ session }: { session: Session }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(session.user.name);
  const [username, setUsername] = useState(session.user.displayUsername ?? session.user.username ?? "");
  const check = useUsernameCheck(username, session.user.username);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { data, errors } = validate(profileSetupSchema, { name, username });
    setErrors(errors ?? {});
    if (!data) return;
    if (check.status === "taken") return setErrors({ username: check.message });

    setLoading(true);
    const usernameChanged = data.username !== (session.user.displayUsername ?? session.user.username);
    const { error } = await authClient.updateUser({
      name: data.name,
      ...(usernameChanged ? { username: data.username, displayUsername: data.username } : {}),
    });
    setLoading(false);
    if (error?.code === "USERNAME_IS_ALREADY_TAKEN") return setErrors({ username: "Ez a felhasználónév már foglalt" });
    if (error) {
      toast.error(errorMessage(error, "Nem sikerült menteni a profilod"));
      return;
    }
    toast.success("Profil mentve");
    await queryClient.invalidateQueries({ queryKey: ["session"] });
  }

  return (
    <SectionCard title="Profil">
      <form onSubmit={onSubmit} noValidate>
        <SectionBody>
          <div className="grid max-w-md gap-5">
            <AvatarPicker
              name={session.user.name}
              image={session.user.image}
              onChange={() => queryClient.invalidateQueries({ queryKey: ["session"] })}
            />
            <TextField label="Teljes név" placeholder="Kovács Anna" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
            <TextField
              label="Felhasználónév"
              placeholder="kovacsanna"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={errors.username ?? (check.status === "taken" || check.status === "invalid" ? check.message : undefined)}
              hint={check.status === "checking" ? "Ellenőrzés…" : "A felhasználóneveddel is bejelentkezhetsz."}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
        </SectionBody>
        <SectionFooter>
          <LoadingButton type="submit" loading={loading} disabled={check.status === "checking"}>
            Mentés
          </LoadingButton>
        </SectionFooter>
      </form>
    </SectionCard>
  );
}
