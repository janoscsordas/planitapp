import { useState } from "react";
import { toast } from "sonner";
import { authClient, type Session } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { SectionBody, SectionCard } from "@/components/section-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert, type Status } from "@/components/status-alert";

export function DeleteAccountCard({ session }: { session: Session }) {
  const [status, setStatus] = useState<Status>(null);
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard
      danger
      title="Fiók törlése"
      description="Véglegesen törli a fiókodat. Előbb töröld vagy add át a tulajdonodban lévő projekteket."
    >
      <SectionBody>
        {status && <StatusAlert tone={status.tone}>{status.text}</StatusAlert>}
        <ConfirmDialog
          title="Törlöd a fiókodat?"
          description="E-mailben küldünk egy megerősítő linket. A fiókod a link megnyitásakor törlődik."
          confirmLabel="Fiók törlése"
          trigger={
            <LoadingButton variant="destructive" loading={loading} className="justify-self-start">
              Fiók törlése
            </LoadingButton>
          }
          onConfirm={async () => {
            setLoading(true);
            const { error } = await authClient.deleteUser({ callbackURL: "/account-deleted" });
            setLoading(false);
            if (error) toast.error(errorMessage(error, "Nem sikerült törölni a fiókot"));
            else setStatus({ tone: "info", text: `A törlés megerősítéséhez nyisd meg a linket, amelyet ide küldtünk: ${session.user.email}` });
          }}
        />
      </SectionBody>
    </SectionCard>
  );
}
