import { createFileRoute } from "@tanstack/react-router";
import { useActiveOrg } from "@/lib/org";
import { Card } from "@/components/ui/card";

export const Route = createFileRoute("/_app/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { org, session, role } = useActiveOrg();
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{org.name}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Signed in as {session.user.name} · {role}
        </p>
      </div>
      <Card>
        <p className="text-sm text-zinc-600">
          Tasks, issues and chat will live here. The organization has {org.members.length} member
          {org.members.length === 1 ? "" : "s"}.
        </p>
      </Card>
    </div>
  );
}
