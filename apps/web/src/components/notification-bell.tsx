import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AtSignIcon, BellIcon, CalendarIcon, CircleCheckIcon, RotateCcwIcon, Trash2Icon, UserPlusIcon, XIcon } from "lucide-react";
import type { NotificationItem, NotificationType } from "@planit/shared";
import { formatDay, formatTime, toDay } from "@/lib/dates";
import { notificationsQuery, useDeleteNotifications, useReadNotifications } from "@/lib/notifications";
import { useActiveOrg } from "@/lib/org";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserAvatar } from "@/components/user-avatar";

const icons = {
  mention: AtSignIcon,
  assigned: UserPlusIcon,
  completed: CircleCheckIcon,
  reopened: RotateCcwIcon,
  due_changed: CalendarIcon,
} satisfies Record<NotificationType, unknown>;

/** What they did, after their name. */
function describe(item: NotificationItem): string {
  const { type, task } = item;
  switch (type) {
    case "mention":
      return item.message?.issue ? `megemlített a #${item.message.issue.number} hibajegyben` : "megemlített a chatben";
    case "assigned":
      return "hozzád rendelt egy feladatot";
    case "completed":
      return "késznek jelölt egy feladatot";
    case "reopened":
      return "újra megnyitott egy feladatot";
    case "due_changed":
      return task?.dueDate ? `módosította a határidőt: ${formatDay(task.dueDate)}` : "törölte a határidőt";
  }
}

/** What has happened to the user in this project, in the top bar. */
export function NotificationBell() {
  const { org } = useActiveOrg();
  const { data, isError } = useQuery(notificationsQuery(org.id));
  const read = useReadNotifications(org.id);
  const remove = useDeleteNotifications(org.id);
  const [open, setOpen] = useState(false);
  const { notifications = [], unread = 0 } = data ?? {};
  const hasRead = notifications.some((n) => n.readAt);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative" aria-label={unread > 0 ? `Értesítések, ${unread} olvasatlan` : "Értesítések"}>
          <BellIcon />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} className="w-[min(24rem,calc(100vw-1rem))] p-0" aria-label="Értesítések">
        <div className="flex h-12 items-center justify-between border-b pr-2 pl-4">
          <h2 className="text-sm font-semibold">Értesítések</h2>
          <div className="flex items-center gap-1">
            {hasRead && (
              <Button variant="ghost" size="sm" className="text-muted-foreground" title="Olvasottak törlése" onClick={() => remove.mutate(undefined)}>
                <Trash2Icon aria-hidden />
                <span className="max-sm:sr-only">Olvasottak törlése</span>
              </Button>
            )}
            {unread > 0 && (
              <Button variant="ghost" size="sm" className="text-brand" onClick={() => read.mutate(undefined)}>
                Mind olvasott
              </Button>
            )}
          </div>
        </div>
        {notifications.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted-foreground">
            {isError ? (
              "Nem sikerült betölteni az értesítéseket."
            ) : (
              <>
                <p className="font-medium text-foreground">Nincs értesítésed</p>
                <p className="mt-1">Itt szólunk, ha valaki megemlít, vagy változik egy feladatod.</p>
              </>
            )}
          </div>
        ) : (
          <ul className="max-h-[min(28rem,70svh)] overflow-y-auto overscroll-contain p-1">
            {notifications.map((item) => (
              <li key={item.id} className="group/item relative">
                <Item
                  item={item}
                  orgSlug={org.slug}
                  onOpen={() => {
                    setOpen(false);
                    if (!item.readAt) read.mutate(item.id);
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="absolute top-2 right-2 text-muted-foreground opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100 pointer-coarse:opacity-100"
                  aria-label="Értesítés törlése"
                  title="Törlés"
                  onClick={() => remove.mutate(item.id)}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Item({ item, orgSlug, onOpen }: { item: NotificationItem; orgSlug: string; onOpen: () => void }) {
  const Icon = icons[item.type];
  const name = item.actor?.name ?? "Törölt felhasználó";
  const className = cn(
    "flex items-start gap-3 rounded-md py-2.5 pr-10 pl-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
    !item.readAt && "bg-brand/5",
  );
  const content = (
    <>
      <span className="relative shrink-0">
        <UserAvatar name={name} image={item.actor?.image} size="sm" />
        <span className="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full bg-popover text-brand">
          <Icon className="size-3.5" aria-hidden />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">
          <span className="font-medium">{name}</span> {describe(item)}
        </span>
        <span className="line-clamp-2 wrap-anywhere text-muted-foreground">{item.task?.title ?? item.message?.text}</span>
        <time dateTime={item.createdAt} className="mt-0.5 block text-xs text-muted-foreground">
          {formatDay(toDay(new Date(item.createdAt)))} {formatTime(item.createdAt)}
        </time>
      </span>
      {!item.readAt && (
        <>
          <span className="sr-only">Olvasatlan</span>
          {/* Where the delete button appears on hover. The tint above still tells them apart on touch screens. */}
          <span aria-hidden className="absolute top-4 right-4 size-2 rounded-full bg-brand group-focus-within/item:hidden group-hover/item:hidden pointer-coarse:hidden" />
        </>
      )}
    </>
  );
  return item.message?.issue ? (
    <Link
      to="/$orgSlug/issues/$issueId"
      params={{ orgSlug, issueId: item.message.issue.id }}
      search={{ message: item.message.seq }}
      className={className}
      onClick={onOpen}
    >
      {content}
    </Link>
  ) : item.message ? (
    <Link to="/$orgSlug/chat" params={{ orgSlug }} search={{ message: item.message.seq }} className={className} onClick={onOpen}>
      {content}
    </Link>
  ) : (
    <Link to="/$orgSlug/tasks" params={{ orgSlug }} search={{ task: item.task?.id }} className={className} onClick={onOpen}>
      {content}
    </Link>
  );
}
