/** Micșorează o poză (respectând orientarea EXIF) și o întoarce ca data URL (JPEG sau, unde se poate, WebP). */
export async function resizeImage(source: Blob | string, maxSide: number, quality = 0.85, type: 'image/jpeg' | 'image/webp' = 'image/jpeg'): Promise<string> {
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Poza nu a putut fi citită.'));
      img.src = URL.createObjectURL(blob);
    });
  }
  const w = bitmap.width;
  const h = bitmap.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browserul nu poate procesa poza.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ('close' in bitmap) bitmap.close();
  if (type === 'image/webp') {
    // Safari mai vechi nu scrie WebP și întoarce PNG (mult mai mare): atunci rămâne JPEG.
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Poza care se păstrează la cafea. Se vede cel mult cât o carte de joc (112 × 144 px), deci 600 px
 * pe latura lungă ajung și pe ecranele cele mai fine; ~40 KB în loc de ~250 KB, la fiecare sincronizare.
 */
export const storedPhoto = (source: Blob | string) => resizeImage(source, 600, 0.72, 'image/webp');
