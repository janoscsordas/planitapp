import { useState } from "react";
import { LinkIcon } from "lucide-react";
import { INVITABLE_ROLES, INVITE_LINK_EXPIRY_OPTIONS, INVITE_LINK_MAX_USES_OPTIONS, roleLabel } from "@planit/shared";
import { today } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { SelectField } from "@/components/form-fields";
import { TaskCard } from "@/components/tasks/task-card";
import { UserAvatar } from "@/components/user-avatar";
import { sampleMembers, sampleTask } from "./sample-data";

const roleOptions = INVITABLE_ROLES.map((value) => ({ value, label: roleLabel(value) }));

/** The invite link settings, with what they mean in words. */
export function InviteDemo() {
  const [role, setRole] = useState("member");
  const [expires, setExpires] = useState("7");
  const [maxUses, setMaxUses] = useState("10");

  const until = expires === "never" ? "Nem jár le" : `${expires} napig érvényes`;
  const uses = maxUses === "unlimited" ? "bárhányan csatlakozhatnak vele" : maxUses === "1" ? "egy ember csatlakozhat vele" : `legfeljebb ${maxUses} ember csatlakozhat vele`;

  return (
    <div className="rounded-xl border bg-background p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Szerepkör" options={roleOptions} value={role} onValueChange={setRole} />
        <SelectField label="Lejárat" options={INVITE_LINK_EXPIRY_OPTIONS} value={expires} onValueChange={setExpires} />
        <SelectField label="Használatok száma" options={INVITE_LINK_MAX_USES_OPTIONS} value={maxUses} onValueChange={setMaxUses} />
      </div>
      <div className="mt-5 flex items-start gap-3 border-t pt-4">
        <LinkIcon className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="truncate font-mono text-xs leading-5">planitapp.hu/join/…</p>
          <p aria-live="polite" className="mt-1 text-muted-foreground">
            {until}, {uses}. Szerepkör: {roleLabel(role).toLowerCase()}.
          </p>
        </div>
      </div>
    </div>
  );
}

const roles = ["owner", "admin", "member"];

export function RolesDemo() {
  return (
    <ul className="divide-y rounded-xl border bg-background">
      {sampleMembers.map(({ id, user }, i) => (
        <li key={id} className="flex items-center gap-3 px-4 py-3 text-sm">
          <UserAvatar name={user.name} size="sm" />
          <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
          <Badge variant="outline">{roleLabel(roles[i]!)}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function DeadlinesDemo() {
  const tasks = [
    sampleTask({ id: "late", title: "Számla befizetése", priority: "urgent", dueDate: today(-1), assigneeIds: ["bence"] }),
    sampleTask({ id: "today", title: "Vevők visszahívása", priority: "high", dueDate: today(), assigneeIds: ["anna", "eszter"] }),
    sampleTask({ id: "later", title: "Polcok átrendezése", priority: "low", dueDate: today(6), assigneeIds: ["eszter"] }),
  ];
  return (
    <div className="grid gap-2">
      {tasks.map((task) => (
        <TaskCard key={task.id} task={task} members={sampleMembers} className="cursor-default bg-background hover:border-border" />
      ))}
    </div>
  );
}
