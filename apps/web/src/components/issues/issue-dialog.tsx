import { useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PlusIcon, XIcon } from "lucide-react";
import {
  ISSUE_LABELS_MAX,
  ISSUE_LABEL_MAX_LENGTH,
  SUGGESTED_ISSUE_LABELS,
  createIssueSchema,
  type CreateIssueInput,
  type Issue,
  type UpdateIssueInput,
} from "@planit/shared";
import { issueLabelsQuery } from "@/lib/issues";
import { validate, type FieldErrors } from "@/lib/form";
import { useActiveOrg } from "@/lib/org";
import { tasksQuery } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldShell, TextField, TextareaField } from "@/components/form-fields";
import { LoadingButton } from "@/components/loading-button";
import { StatusDot } from "@/components/tasks/status-menu";
import { IssueLabel } from "./issue-meta";

interface Values {
  title: string;
  description: string;
  labels: string[];
  taskId: string | null;
}

const NO_TASK = "none";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface IssueDialogProps {
  /** The one to edit, or null for a new one. */
  issue: Issue | null;
  /** For a new one. */
  defaultTaskId?: string | null;
  /** Called once the closing animation is over, so it can unmount this. */
  onClose: () => void;
  /** Rejects when saving failed; the dialog then stays open. */
  onCreate: (values: CreateIssueInput) => Promise<unknown>;
  onEdit: (changes: UpdateIssueInput) => Promise<unknown>;
}

export function IssueDialog({ issue, defaultTaskId = null, onClose, onCreate, onEdit }: IssueDialogProps) {
  const { org } = useActiveOrg();
  const { data: tasks = [] } = useQuery(tasksQuery(org.id));
  const [initial] = useState<Values>(() =>
    issue
      ? { title: issue.title, description: issue.description, labels: issue.labels, taskId: issue.task?.id ?? null }
      : { title: "", description: "", labels: [], taskId: defaultTaskId },
  );
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(true);
  const closing = useRef(false);

  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((current) => ({ ...current, [key]: value }));
  const dirty = !same(initial, values);

  function close() {
    closing.current = true;
    setOpen(false);
  }

  // Unfinished ones first, then what has changed lately. The linked one stays even if it's not loaded (finished long ago).
  const taskOptions = useMemo(() => {
    const sorted = tasks
      .toSorted((a, b) => Number(a.status === "done") - Number(b.status === "done") || b.updatedAt.localeCompare(a.updatedAt))
      .map((t) => ({ id: t.id, title: t.title, status: t.status }));
    if (issue?.task && !sorted.some((t) => t.id === issue.task!.id)) sorted.unshift({ ...issue.task, status: "done" });
    return sorted;
  }, [tasks, issue]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(createIssueSchema, values);
    setErrors(errors ?? {});
    if (!data) return;

    const changes = Object.fromEntries(
      (Object.keys(data) as (keyof Values)[]).filter((key) => !same(initial[key], data[key])).map((key) => [key, data[key]]),
    ) as UpdateIssueInput;
    if (issue && Object.keys(changes).length === 0) return close();

    setSaving(true);
    try {
      await (issue ? onEdit(changes) : onCreate(data));
      close();
    } catch {
      setSaving(false); // the mutation has already shown the error
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && close()}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl"
        onInteractOutside={(e) => dirty && e.preventDefault()}
        onCloseAutoFocus={() => closing.current && onClose()}
      >
        <DialogHeader>
          <DialogTitle>{issue ? `#${issue.number} szerkesztése` : "Új hibajegy"}</DialogTitle>
          <DialogDescription>
            {issue ? "Módosítsd a hibajegy adatait." : "Írd le a problémát. A csapat a hibajegy szálában tudja megbeszélni."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate className="grid gap-6">
          <FieldGroup className="gap-5">
            <TextField
              label="Cím"
              placeholder="Pl. Nem működik a bejelentkezés Safariban"
              value={values.title}
              onChange={(e) => set("title", e.target.value)}
              error={errors.title}
              autoFocus
            />
            <TextareaField
              label="Leírás"
              placeholder="Mi történt, mit vártál helyette, hogyan lehet előidézni…"
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              error={errors.description}
              className="max-h-72 min-h-32"
            />
            <TaskField options={taskOptions} value={values.taskId} onChange={(v) => set("taskId", v)} error={errors.taskId} />
            <LabelsField value={values.labels} onChange={(v) => set("labels", v)} error={errors.labels} />
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={close}>
              Mégse
            </Button>
            <LoadingButton type="submit" loading={saving}>
              {issue ? "Mentés" : "Létrehozás"}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface TaskFieldProps {
  options: { id: string; title: string; status: Parameters<typeof StatusDot>[0]["status"] }[];
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
}

function TaskField({ options, value, onChange, error }: TaskFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label="Kapcsolódó feladat" error={error} hint="Melyik feladathoz tartozik a probléma.">
      <Select value={value ?? NO_TASK} onValueChange={(v) => onChange(v === NO_TASK ? null : v)}>
        <SelectTrigger id={id} className="w-full" aria-describedby={`${id}-message`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          <SelectItem value={NO_TASK}>
            <span className="text-muted-foreground">Nincs kapcsolódó feladat</span>
          </SelectItem>
          {options.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              <StatusDot status={t.status} />
              <span className="truncate">{t.title}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

function LabelsField({ value, onChange, error }: { value: string[]; onChange: (value: string[]) => void; error?: string }) {
  const id = useId();
  const { org } = useActiveOrg();
  const { data: used = [] } = useQuery(issueLabelsQuery(org.id));
  const [text, setText] = useState("");
  const full = value.length >= ISSUE_LABELS_MAX;

  const suggestions = useMemo(() => {
    const typed = text.trim().toLocaleLowerCase("hu");
    return [...new Set([...used, ...SUGGESTED_ISSUE_LABELS])]
      .filter((l) => !value.includes(l) && (!typed || l.includes(typed)))
      .slice(0, 12);
  }, [used, value, text]);

  function add(label: string) {
    const clean = label.trim().toLocaleLowerCase("hu").slice(0, ISSUE_LABEL_MAX_LENGTH);
    if (clean && !value.includes(clean) && !full) onChange([...value, clean]);
    setText("");
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault(); // not the form's submit
      add(text);
    } else if (e.key === "Backspace" && !text && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <FieldShell id={id} label="Címkék" error={error} hint="Írj be egy címkét, és nyomj Entert, vagy válassz az alábbiak közül.">
      <div
        className={cn(
          "flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 shadow-xs dark:bg-input/30",
          "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        )}
      >
        {value.map((label) => (
          <IssueLabel key={label} label={label} className="pr-0.5">
            <span
              role="button"
              tabIndex={0}
              aria-label={`${label} címke eltávolítása`}
              className="grid size-4 cursor-pointer place-items-center rounded-full outline-none hover:bg-(--label)/25 focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onChange(value.filter((l) => l !== label))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onChange(value.filter((l) => l !== label));
              }}
            >
              <XIcon className="size-3" />
            </span>
          </IssueLabel>
        ))}
        <input
          id={id}
          value={text}
          disabled={full}
          maxLength={ISSUE_LABEL_MAX_LENGTH}
          placeholder={full ? `Legfeljebb ${ISSUE_LABELS_MAX} címke` : value.length ? "" : "Pl. hiba"}
          aria-describedby={`${id}-message`}
          className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => text.trim() && add(text)}
        />
      </div>
      {suggestions.length > 0 && !full && (
        <div className="flex flex-wrap gap-1.5" aria-label="Javasolt címkék">
          {suggestions.map((label) => (
            <IssueLabel key={label} label={label} onClick={() => add(label)} className="opacity-75 hover:opacity-100" aria-label={`${label} címke hozzáadása`}>
              <PlusIcon className="size-3" aria-hidden />
            </IssueLabel>
          ))}
          {text.trim() && !suggestions.includes(text.trim().toLocaleLowerCase("hu")) && (
            <Button type="button" variant="ghost" size="sm" className="h-5 px-2 text-xs" onClick={() => add(text)}>
              <PlusIcon /> „{text.trim()}” hozzáadása
            </Button>
          )}
        </div>
      )}
    </FieldShell>
  );
}
