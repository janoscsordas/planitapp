import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/lib/utils";
import { useActiveOrg } from "@/lib/org";

/** Full-width list row inside a SectionCard. */
export const rowClass = "rounded-none border-0 border-b border-border px-6 last:border-b-0";
/** Buttons of a row: on their own line on phones, where they would squeeze the text. */
export const rowActions = "max-sm:w-full max-sm:justify-end";
export const dangerGhost = "text-destructive hover:text-destructive";

export const formatDate = (date: string | Date) => new Date(date).toLocaleDateString("hu-HU");

export function useRefreshOrg() {
  const queryClient = useQueryClient();
  const { org } = useActiveOrg();
  return () => queryClient.invalidateQueries({ queryKey: ["organization", org.id] });
}

/** Runs a change to the members or invitations, shows how it went and refreshes the project. */
export function useMemberAction() {
  const refresh = useRefreshOrg();
  return async (success: string, action: () => Promise<{ error: { message?: string } | null }>) => {
    const { error } = await action();
    if (error) toast.error(errorMessage(error, "Valami hiba történt"));
    else toast.success(success);
    await refresh();
  };
}
