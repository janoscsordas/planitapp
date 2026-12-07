import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Rendered at the end of the label row, e.g. a forgotten-password link. */
  labelAction?: ReactNode;
}

type InputProps = FieldShellProps & Omit<ComponentProps<"input">, "id">;

/** Label, control and message. Give the control the same `id`. */
export function FieldShell({ id, label, error, hint, labelAction, children }: FieldShellProps & { id: string; children: ReactNode }) {
  return (
    <Field data-invalid={!!error || undefined} className="gap-2">
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {labelAction}
      </div>
      {children}
      {error ? (
        <FieldError id={`${id}-message`}>{error}</FieldError>
      ) : (
        hint && <FieldDescription id={`${id}-message`}>{hint}</FieldDescription>
      )}
    </Field>
  );
}

function controlProps(id: string, { error, hint }: FieldShellProps) {
  return { id, "aria-invalid": !!error || undefined, "aria-describedby": error || hint ? `${id}-message` : undefined };
}

export function TextField({ label, error, hint, labelAction, ...props }: InputProps) {
  const id = useId();
  const shell = { label, error, hint, labelAction };
  return (
    <FieldShell id={id} {...shell}>
      <Input {...controlProps(id, shell)} {...props} />
    </FieldShell>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordField({ label, error, hint, labelAction, ...props }: Omit<InputProps, "type">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const shell = { label, error, hint, labelAction };
  return (
    <FieldShell id={id} {...shell}>
      <InputGroup>
        <InputGroupInput placeholder="••••••••" {...controlProps(id, shell)} {...props} type={visible ? "text" : "password"} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label={visible ? "Jelszó elrejtése" : "Jelszó megjelenítése"} onClick={() => setVisible((v) => !v)}>
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </FieldShell>
  );
}

export function TextareaField({ label, error, hint, labelAction, ...props }: FieldShellProps & Omit<ComponentProps<"textarea">, "id">) {
  const id = useId();
  const shell = { label, error, hint, labelAction };
  return (
    <FieldShell id={id} {...shell}>
      <Textarea {...controlProps(id, shell)} {...props} />
    </FieldShell>
  );
}

interface SelectFieldProps {
  label: string;
  name?: string;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  options: readonly { value: string; label: string }[];
}

/** With `name` and `defaultValue`, its value is part of the surrounding form's FormData. */
export function SelectField({ label, options, ...props }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label}>
      <Select {...props}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}
