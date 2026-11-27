import { useRef, useState } from "react";
import { AVATAR_SIZE_PX } from "@planit/shared";
import { api, unwrap } from "@/lib/api";
import { toSquareImage } from "@/lib/image";
import { cn, errorMessage } from "@/lib/utils";
import { Button } from "./ui/button";

const sizes = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-20 text-xl" } as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, image, size = "md", className }: { name: string; image?: string | null; size?: keyof typeof sizes; className?: string }) {
  const [broken, setBroken] = useState(false);
  const base = cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-full", sizes[size], className);
  if (image && !broken) {
    return <img src={image} alt="" className={cn(base, "object-cover")} onError={() => setBroken(true)} referrerPolicy="no-referrer" />;
  }
  return (
    <span className={cn(base, "bg-zinc-200 font-semibold text-zinc-600")} aria-hidden>
      {initials(name) || "?"}
    </span>
  );
}

/** Avatar preview with upload/remove. Uploads immediately; calls onChange with the new URL. */
export function AvatarPicker({ name, image, onChange }: { name: string; image: string | null | undefined; onChange: (image: string | null) => void | Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const blob = await toSquareImage(file, AVATAR_SIZE_PX);
      const { image } = await unwrap(api.me.avatar.$post({ form: { file: new File([blob], "avatar", { type: blob.type }) } }));
      await onChange(image);
    } catch (err) {
      setError(errorMessage(err, "Upload failed"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await unwrap(api.me.avatar.$delete());
      await onChange(null);
    } catch (err) {
      setError(errorMessage(err, "Could not remove picture"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} image={image} size="lg" />
      <div className="grid gap-2">
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="h-8 px-3" loading={busy} onClick={() => input.current?.click()}>
            {image ? "Change picture" : "Upload picture"}
          </Button>
          {image && (
            <Button type="button" variant="ghost" className="h-8 px-3" disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
        <p className={cn("text-xs", error ? "text-red-600" : "text-zinc-500")}>{error ?? "PNG, JPEG or WebP. Cropped to a square."}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
