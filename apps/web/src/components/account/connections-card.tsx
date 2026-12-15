import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/utils";
import { SectionBody, SectionCard } from "@/components/section-card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { LoadingButton } from "@/components/loading-button";

export function ConnectionsCard({ githubAccountId, canUnlink }: { githubAccountId?: string; canUnlink: boolean }) {
  const githubLinked = !!githubAccountId;
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  return (
    <SectionCard title="Összekapcsolt fiókok">
      <SectionBody>
        <Item variant="outline" size="sm">
          <ItemContent>
            <ItemTitle>GitHub</ItemTitle>
            <ItemDescription>{githubLinked ? "Összekapcsolva" : "Nincs összekapcsolva"}</ItemDescription>
          </ItemContent>
          <ItemActions>
            {githubLinked ? (
              <LoadingButton
                variant="outline"
                size="sm"
                loading={loading}
                disabled={!canUnlink}
                title={canUnlink ? undefined : "Előbb állíts be jelszót, hogy később is be tudj lépni"}
                onClick={async () => {
                  setLoading(true);
                  const { error } = await authClient.unlinkAccount({ accountId: githubAccountId! });
                  setLoading(false);
                  if (error) toast.error(errorMessage(error, "Nem sikerült leválasztani a GitHub-fiókot"));
                  else toast.success("GitHub-fiók leválasztva");
                  await queryClient.invalidateQueries({ queryKey: ["accounts"] });
                }}
              >
                Leválasztás
              </LoadingButton>
            ) : (
              <LoadingButton
                variant="outline"
                size="sm"
                loading={loading}
                onClick={async () => {
                  setLoading(true);
                  // Come back to this page with the dialog still open.
                  const callbackURL = window.location.pathname + window.location.search;
                  const { error } = await authClient.linkSocial({ provider: "github", callbackURL });
                  if (error) {
                    setLoading(false);
                    toast.error(errorMessage(error, "A GitHub most nem érhető el"));
                  }
                }}
              >
                Összekapcsolás
              </LoadingButton>
            )}
          </ItemActions>
        </Item>
      </SectionBody>
    </SectionCard>
  );
}
