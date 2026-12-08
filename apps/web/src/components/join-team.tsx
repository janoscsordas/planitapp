import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { parseInviteToken, roleLabel } from "@planit/shared";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { TextField } from "@/components/form-fields";

/** Pending invitations, each linking to the page where it can be accepted. */
export function InvitationList({ invitations }: { invitations: { id: string; role: string; organizationName?: unknown }[] }) {
  return (
    <ItemGroup className="gap-2">
      {invitations.map((inv) => (
        <div key={inv.id} role="listitem">
          <Item variant="outline" size="sm" asChild>
            <Link to="/accept-invitation/$invitationId" params={{ invitationId: inv.id }}>
              <ItemContent>
                <ItemTitle>
                  {typeof inv.organizationName === "string" ? inv.organizationName : "Egy szervezet"}
                </ItemTitle>
                <ItemDescription>{roleLabel(inv.role)}</ItemDescription>
              </ItemContent>
              <ItemActions>
                Megnyitás <ChevronRightIcon className="size-4" />
              </ItemActions>
            </Link>
          </Item>
        </div>
      ))}
    </ItemGroup>
  );
}

/** Lets the user paste an invite link (or its token). */
export function InviteLinkForm() {
  const navigate = useNavigate();
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | undefined>();

  function openLink(e: React.FormEvent) {
    e.preventDefault();
    const token = parseInviteToken(link);
    if (!token) return setLinkError("Ez nem tűnik meghívólinknek");
    void navigate({ to: "/join/$token", params: { token } });
  }

  return (
    <form onSubmit={openLink} noValidate>
      <FieldGroup className="gap-5">
        <TextField
          label="Meghívólink"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            setLinkError(undefined);
          }}
          error={linkError}
          placeholder="https://planitapp.hu/join/…"
        />
        <Button type="submit" variant="outline" disabled={!link.trim()}>
          Link megnyitása
        </Button>
      </FieldGroup>
    </form>
  );
}
