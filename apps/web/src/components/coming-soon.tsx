import { Link, useParams } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { workspaceNav } from "@/lib/nav";

/** Placeholder for a workspace area that isn't built yet. */
export function ComingSoon({ to }: { to: (typeof workspaceNav)[number]["to"] }) {
  const { label, description, icon: Icon } = workspaceNav.find((item) => item.to === to)!;
  const params = useParams({ from: "/$orgSlug" });
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyMedia className="size-14 rounded-2xl [&_svg]:size-7 bg-brand/10 text-brand">
            <Icon />
          </EmptyMedia>
          <EmptyTitle>{label}: hamarosan</EmptyTitle>
          <EmptyDescription>Ezen még dolgozunk.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/$orgSlug" params={params}>Vissza az áttekintéshez</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
