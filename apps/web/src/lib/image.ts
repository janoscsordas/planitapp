export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Cut a square area (in image pixels) out of an image file and downscale it, re-encoded in the browser.
 * Keeps uploads tiny and strips metadata (EXIF location etc.) before anything leaves the device.
 */
export async function cropImage(file: File, area: CropArea, size: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Ezt a fájlt nem tudjuk képként megnyitni");
  });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.max(1, Math.min(size, Math.round(area.width)));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // Browsers without WebP encoding fall back to PNG, which the API also accepts.
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Nem sikerült feldolgozni a képet"))), "image/webp", 0.85),
  );
}
