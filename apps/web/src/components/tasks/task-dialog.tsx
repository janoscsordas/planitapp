import { useId, useRef, useState } from "react";
import { hu } from "react-day-picker/locale/hu";
import { CalendarIcon, ChevronDownIcon, Trash2Icon, XIcon } from "lucide-react";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  createTaskSchema,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type UpdateTaskInput,
} from "@planit/shared";
import { formatDay, fromDay, toDay } from "@/lib/dates";
import { validate, type FieldErrors } from "@/lib/form";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldGroup } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FieldShell, SelectField, TextField, TextareaField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";
import { AssigneeAvatars, type TaskMember } from "./task-meta";

type Values = Pick<Task, "title" | "description" | "status" | "priority" | "dueDate" | "assigneeIds">;

const statusOptions = TASK_STATUSES.map((value) => ({ value, label: TASK_STATUS_LABELS[value] }));
const priorityOptions = TASK_PRIORITIES.map((value) => ({ value, label: TASK_PRIORITY_LABELS[value] }));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only what the user changed, so edits other people make to other fields survive. */
function changedFields(from: Values, to: Values): UpdateTaskInput {
  return Object.fromEntries(
    (Object.keys(to) as (keyof Values)[]).filter((key) => !same(from[key], to[key])).map((key) => [key, to[key]]),
  );
}

interface TaskDialogProps {
  /** The task to edit, or null for a new one. Remount (`key`) to switch between tasks. */
  task: Task | null;
  defaultStatus?: TaskStatus;
  members: TaskMember[];
  canDelete?: boolean;
  /** Called once the closing animation is over, so it can unmount this. */
  onClose: () => void;
  /** Rejects when saving failed; the dialog then stays open. */
  onCreate: (values: Values) => Promise<unknown>;
  onEdit: (changes: UpdateTaskInput) => Promise<unknown>;
  onDelete: () => void;
}

/** A new task is a quick form in a dialog. An existing one opens in a sheet, which has room for long descriptions and keeps the board in view. */
export function TaskDialog({ task, defaultStatus = "todo", members, canDelete, onClose, onCreate, onEdit, onDelete }: TaskDialogProps) {
  // What the user started from. `task` itself keeps changing as others edit it.
  const [initialTask] = useState(task);
  const [initial] = useState<Values>(() => {
    if (!task) return { title: "", description: "", status: defaultStatus, priority: "medium", dueDate: null, assigneeIds: [] };
    const { title, description, status, priority, dueDate, assigneeIds } = task;
    return { title, description, status, priority, dueDate, assigneeIds };
  });
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(true);
  const closing = useRef(false); // tells apart closing from being unmounted by a navigation

  function close() {
    closing.current = true;
    setOpen(false);
  }

  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((current) => ({ ...current, [key]: value }));
  const dirty = !same(initial, values);
  const changedByOthers = !saving && task && task.updatedAt !== initialTask?.updatedAt;
  const author = task && members.find((m) => m.userId === task.createdBy)?.user.name;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(createTaskSchema, values);
    setErrors(errors ?? {});
    if (!data) return;

    // Somebody may have left the organization since they were picked.
    const isMember = (id: string) => members.some((m) => m.id === id);
    const next: Values = { ...data, assigneeIds: data.assigneeIds.filter(isMember) };
    const changes = changedFields({ ...initial, assigneeIds: initial.assigneeIds.filter(isMember) }, next);
    if (task && Object.keys(changes).length === 0) return close();

    setSaving(true);
    try {
      await (task ? onEdit(changes) : onCreate(next));
      close();
    } catch {
      setSaving(false); // the mutation has already shown the error
    }
  }

  const contentProps = {
    // A stray click shouldn't throw away what was typed.
    onInteractOutside: (e: Event) => dirty && e.preventDefault(),
    // Runs after the content has animated out and is gone.
    onCloseAutoFocus: () => closing.current && onClose(),
  };

  const content = (
    <>
      <DialogHeader className={cn(task && "border-b p-4 pr-12 text-left sm:px-6")}>
        <DialogTitle>{task ? "Feladat szerkesztése" : "Új feladat"}</DialogTitle>
        <DialogDescription className={cn(!task && "sr-only")}>
          {task
            ? `Létrehozva: ${new Date(task.createdAt).toLocaleDateString("hu-HU")}${author ? ` · ${author}` : ""}`
            : "Add meg a feladat adatait."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={onSubmit} noValidate className={task ? "flex min-h-0 flex-1 flex-col" : "grid gap-6"}>
        <FieldGroup className={cn("gap-5", task && "min-h-0 flex-1 overflow-y-auto p-4 sm:p-6")}>
          {changedByOthers && (
            <StatusAlert tone="info">Ezt a feladatot közben módosították. Mentéskor csak az általad átírt mezők változnak.</StatusAlert>
          )}
          <TextField label="Feladat neve" placeholder="Pl. Kezdőlap megtervezése" value={values.title} onChange={(e) => set("title", e.target.value)} error={errors.title} autoFocus={!task} />
          <TextareaField
            label="Leírás"
            placeholder="Részletek, linkek, tudnivalók…"
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            error={errors.description}
            className={task ? "min-h-40" : "max-h-64 min-h-24"}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField label="Állapot" options={statusOptions} value={values.status} onValueChange={(v) => set("status", v as TaskStatus)} />
            <SelectField label="Prioritás" options={priorityOptions} value={values.priority} onValueChange={(v) => set("priority", v as TaskPriority)} />
            <DueDateField value={values.dueDate} onChange={(v) => set("dueDate", v)} error={errors.dueDate} />
            <AssigneesField members={members} value={values.assigneeIds} onChange={(v) => set("assigneeIds", v)} error={errors.assigneeIds} />
          </div>
        </FieldGroup>

        <DialogFooter className={cn(task && "flex-row justify-end border-t p-4 sm:px-6")}>
          {task && canDelete && (
            <ConfirmDialog
              title="Törlöd ezt a feladatot?"
              description={task.title}
              confirmLabel="Törlés"
              onConfirm={onDelete}
              trigger={
                <Button type="button" variant="ghost" disabled={saving} className="mr-auto text-destructive hover:text-destructive">
                  <Trash2Icon /> Törlés
                </Button>
              }
            />
          )}
          <Button type="button" variant="outline" disabled={saving} onClick={close}>
            Mégse
          </Button>
          <LoadingButton type="submit" loading={saving}>
            {task ? "Mentés" : "Létrehozás"}
          </LoadingButton>
        </DialogFooter>
      </form>
    </>
  );

  const rootProps = { open, onOpenChange: (next: boolean) => !next && !saving && close() };
  return task ? (
    <Sheet {...rootProps}>
      <SheetContent
        {...contentProps}
        className="w-full gap-0 outline-none sm:max-w-xl"
        // Not the first field: people often open a task just to read it, and its name would be selected, ready to be overwritten.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        {content}
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog {...rootProps}>
      <DialogContent {...contentProps} className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        {content}
      </DialogContent>
    </Dialog>
  );
}

function DueDateField({ value, onChange, error }: { value: string | null; onChange: (value: string | null) => void; error?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = value ? fromDay(value) : undefined;
  return (
    <FieldShell id={id} label="Határidő" error={error}>
      <div className="flex gap-1">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button id={id} type="button" variant="outline" className={cn("flex-1 justify-start font-normal", !value && "text-muted-foreground")}>
              <CalendarIcon className="text-muted-foreground" />
              {value ? formatDay(value) : "Nincs határidő"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              locale={hu}
              selected={selected}
              defaultMonth={selected}
              autoFocus
              onSelect={(date) => {
                onChange(date ? toDay(date) : null);
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        {value && (
          <Button type="button" variant="ghost" size="icon" aria-label="Határidő törlése" onClick={() => onChange(null)}>
            <XIcon />
          </Button>
        )}
      </div>
    </FieldShell>
  );
}

interface AssigneesFieldProps {
  members: TaskMember[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
}

function AssigneesField({ members, value, onChange, error }: AssigneesFieldProps) {
  const id = useId();
  const selected = members.filter((m) => value.includes(m.id));
  return (
    <FieldShell id={id} label="Felelősök" error={error}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button id={id} type="button" variant="outline" className={cn("w-full justify-start font-normal", !selected.length && "text-muted-foreground")}>
            <AssigneeAvatars members={selected} />
            <span className="truncate">
              {selected.length === 0 ? "Nincs felelős" : selected.length === 1 ? selected[0]!.user.name : `${selected.length} fő`}
            </span>
            <ChevronDownIcon className="ml-auto text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-64 min-w-(--radix-dropdown-menu-trigger-width)">
          {members.map((m) => (
            <DropdownMenuCheckboxItem
              key={m.id}
              checked={value.includes(m.id)}
              onCheckedChange={(checked) => onChange(checked ? [...value, m.id] : value.filter((v) => v !== m.id))}
              onSelect={(e) => e.preventDefault()} // stay open to pick several
            >
              {m.user.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </FieldShell>
  );
}
