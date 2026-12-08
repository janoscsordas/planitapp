import { useRef, useState } from "react";
import Cropper from "react-easy-crop";
import { ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { AVATAR_SIZE_PX } from "@planit/shared";
import { cropImage, type CropArea } from "@/lib/image";
import { errorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { LoadingButton } from "@/components/loading-button";
import { StatusAlert } from "@/components/status-alert";

const MAX_ZOOM = 4;

interface AvatarCropDialogProps {
  file: File;
  /** Object URL of `file`. */
  url: string;
  onClose: () => void;
  /** The browser couldn't decode the file. */
  onUnreadable: () => void;
  /** Uploads the result. A rejection is shown in the dialog so the user can retry. */
  onSave: (image: Blob) => Promise<void>;
}

/** Lets the user position and zoom a picture inside a round frame before it's uploaded. */
export function AvatarCropDialog({ file, url, onClose, onUnreadable, onSave }: AvatarCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<CropArea | null>(null);

  function updateArea(_: CropArea, pixels: CropArea) {
    area.current = pixels;
    setReady(true);
  }

  async function save() {
    if (!area.current) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(await cropImage(file, area.current, AVATAR_SIZE_PX));
    } catch (err) {
      setError(errorMessage(err, "Nem sikerült a feltöltés"));
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      {/* No zoom animation: the cropper measures itself on mount, and a scaled dialog would throw it off. */}
      <DialogContent className="data-[state=open]:zoom-in-100 sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Profilkép beállítása</DialogTitle>
          <DialogDescription>Húzással mozgathatod, a csúszkával, görgővel vagy két ujjal pedig nagyíthatod.</DialogDescription>
        </DialogHeader>

        {error && <StatusAlert>{error}</StatusAlert>}

        <div className={saving ? "pointer-events-none grid gap-4 opacity-60" : "grid gap-4"}>
          <div className="relative h-72 overflow-hidden rounded-lg bg-neutral-950">
            <Cropper
              image={url}
              crop={crop}
              zoom={zoom}
              maxZoom={MAX_ZOOM}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropAreaChange={updateArea}
              mediaProps={{ alt: "", onError: onUnreadable }}
              cropperProps={{ "aria-label": "A kép helyzete. A nyílbillentyűkkel mozgatható." }}
            />
          </div>
          <div className="flex items-center gap-3 text-muted-foreground">
            <ZoomOutIcon className="size-4 shrink-0" aria-hidden />
            <Slider
              aria-label="Nagyítás"
              min={1}
              max={MAX_ZOOM}
              step={0.05}
              value={[zoom]}
              disabled={saving}
              onValueChange={([value]) => setZoom(value ?? 1)}
            />
            <ZoomInIcon className="size-4 shrink-0" aria-hidden />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            Mégse
          </Button>
          <LoadingButton type="button" loading={saving} disabled={!ready} onClick={save}>
            Kép mentése
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
