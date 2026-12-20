import { Suspense, lazy, useRef, useState } from "react";
import { toast } from "sonner";
import { AVATAR_SOURCE_MAX_BYTES } from "@planit/shared";
import { api, unwrap } from "@/lib/api";
import { cn, errorMessage } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/loading-button";

// The cropper library is only needed once a picture has been picked; avatars are shown everywhere.
const AvatarCropDialog = lazy(() => import("@/components/account/avatar-crop-dialog").then((m) => ({ default: m.AvatarCropDialog })));

const sizes = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-20 text-xl" } as const;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export function UserAvatar({ name, image, size = "md", className }: { name: string; image?: string | null; size?: keyof typeof sizes; className?: string }) {
  return (
    <Avatar className={cn(sizes[size], className)}>
      {image && <AvatarImage src={image} alt="" className="object-cover" referrerPolicy="no-referrer" />}
      <AvatarFallback className="font-medium" style={{ fontSize: "inherit" }} aria-hidden>
        {initials(name) || "?"}
      </AvatarFallback>
    </Avatar>
  );
}

const AVATAR_SOURCE_MAX_MB = AVATAR_SOURCE_MAX_BYTES / 1024 / 1024;

/** Avatar preview with upload/remove. Uploads once the picture is cropped; calls onChange with the new URL. */
export function AvatarPicker({ name, image, onChange }: { name: string; image: string | null | undefined; onChange: (image: string | null) => void | Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [source, setSource] = useState<{ file: File; url: string } | null>(null);

  function closeCropper() {
    if (source) URL.revokeObjectURL(source.url);
    setSource(null);
  }

  async function upload(blob: Blob) {
    const { image } = await unwrap(api.me.avatar.$post({ form: { file: new File([blob], "avatar", { type: blob.type }) } }));
    await onChange(image);
    closeCropper();
    toast.success("Profilkép frissítve");
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await unwrap(api.me.avatar.$delete());
      await onChange(null);
      toast.success("Profilkép eltávolítva");
    } catch (err) {
      toast.error(errorMessage(err, "Nem sikerült eltávolítani a képet"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <UserAvatar name={name} image={image} size="lg" />
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <LoadingButton type="button" variant="outline" size="sm" loading={busy} onClick={() => input.current?.click()}>
            {image ? "Kép cseréje" : "Kép feltöltése"}
          </LoadingButton>
          {image && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={remove}>
              Eltávolítás
            </Button>
          )}
        </div>
        <p className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ?? `PNG, JPEG vagy WebP, legfeljebb ${AVATAR_SOURCE_MAX_MB} MB.`}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so picking the same file again still fires
          if (!file) return;
          // Decoding a huge photo for the cropper can freeze the tab, and the result is a small square anyway.
          if (file.size > AVATAR_SOURCE_MAX_BYTES) {
            setError(`A kép legfeljebb ${AVATAR_SOURCE_MAX_MB} MB lehet. Válassz kisebbet.`);
            return;
          }
          setError(null);
          setSource({ file, url: URL.createObjectURL(file) });
        }}
      />
      {source && (
        <Suspense fallback={null}>
          <AvatarCropDialog
            file={source.file}
            url={source.url}
            onClose={closeCropper}
            onUnreadable={() => {
              closeCropper();
              setError("Ezt a fájlt nem tudjuk képként megnyitni");
            }}
            onSave={upload}
          />
        </Suspense>
      )}
    </div>
  );
}
