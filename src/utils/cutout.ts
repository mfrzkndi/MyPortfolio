import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

let segmenterPromise: Promise<ImageSegmenter> | null = null;

async function getSelfieSegmenter(): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
      const wasmPath = `${baseUrl}mediapipe/wasm`;
      const modelPath = `${baseUrl}mediapipe/selfie_segmenter.tflite`;

      const vision = await FilesetResolver.forVisionTasks(wasmPath);
      try {
        return await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } catch {
        return await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      }
    })().catch((err) => {
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

/**
 * Converts a data: URL or image URL into a File object so background removal
 * can run directly on an already-uploaded photo.
 */
export async function imageUrlToFile(url: string, filename = 'profile-photo.png'): Promise<File> {
  if (url.startsWith('data:')) {
    const res = await fetch(url);
    const blob = await res.blob();
    return new File([blob], filename, { type: blob.type || 'image/png' });
  }

  try {
    const res = await fetch(url, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      return new File([blob], filename, { type: blob.type || 'image/png' });
    }
  } catch {
    // Fallback to crossOrigin Image canvas conversion below
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('URL gambar eksternal tidak mengizinkan akses langsung. Silakan unggah file foto dari perangkat.'));
    el.src = url;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');
  ctx.drawImage(img, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membaca gambar dari URL.'))), 'image/png');
  });
  return new File([blob], filename, { type: 'image/png' });
}

async function loadDrawableImage(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca oleh browser.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = ctx.getImageData(0, 0, width, height).data;
  const step = Math.max(4, Math.floor((width * height) / 2500)) * 4;
  for (let i = 3; i < data.length; i += step) {
    if (data[i] < 248) return true;
  }
  return false;
}

export async function fileHasTransparency(file: File): Promise<boolean> {
  if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
    return false;
  }
  const drawable = await loadDrawableImage(file);
  try {
    const scale = Math.min(1, 160 / Math.max(drawable.width, drawable.height));
    const width = Math.max(1, Math.round(drawable.width * scale));
    const height = Math.max(1, Math.round(drawable.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    drawable.draw(ctx, width, height);
    return canvasHasTransparency(ctx, width, height);
  } finally {
    drawable.cleanup();
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Estimates whether the outer corners share a relatively uniform studio backdrop color
 * so we can gently decontaminate colored fringe pixels around hair/shoulders.
 */
function estimateUniformCornerColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] | null {
  const pts: [number, number][] = [
    [4, 4],
    [width - 5, 4],
    [Math.floor(width / 2), 4],
    [4, Math.floor(height * 0.2)],
    [width - 5, Math.floor(height * 0.2)],
  ];
  const samples: [number, number, number][] = [];
  for (const [x, y] of pts) {
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 200) continue;
    samples.push([data[idx], data[idx + 1], data[idx + 2]]);
  }
  if (samples.length < 3) return null;

  const avgR = samples.reduce((s, c) => s + c[0], 0) / samples.length;
  const avgG = samples.reduce((s, c) => s + c[1], 0) / samples.length;
  const avgB = samples.reduce((s, c) => s + c[2], 0) / samples.length;

  const maxSpread = samples.reduce((m, [r, g, b]) => {
    const d = Math.hypot(r - avgR, g - avgG, b - avgB);
    return Math.max(m, d);
  }, 0);

  return maxSpread <= 55 ? [avgR, avgG, avgB] : null;
}

/**
 * Removes portrait background automatically (supports any JPG/photo background:
 * solid studio backdrops AND complex indoor/outdoor scenes) using on-device
 * MediaPipe Selfie Segmentation, with inset-seeded studio flood-fill fallback.
 */
export async function removePhotoBackgroundToPng(
  file: File,
): Promise<{ file: File; previewUrl: string }> {
  const drawable = await loadDrawableImage(file);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(drawable.width, drawable.height));
  const width = Math.max(1, Math.round(drawable.width * scale));
  const height = Math.max(1, Math.round(drawable.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    drawable.cleanup();
    throw new Error('Canvas 2D context tidak tersedia di browser.');
  }

  ctx.drawImage(
    await (async () => {
      const tmp = document.createElement('canvas');
      tmp.width = width;
      tmp.height = height;
      const tCtx = tmp.getContext('2d');
      if (tCtx) drawable.draw(tCtx, width, height);
      return tmp;
    })(),
    0,
    0,
  );
  drawable.cleanup();

  try {
    const segmenter = await getSelfieSegmenter();
    const result = segmenter.segment(canvas);

    try {
      const masks = result.confidenceMasks ?? [];
      const labels = segmenter.getLabels().map((l) => l.toLowerCase());

      let personScores: Float32Array | null = null;
      let maskW = width;
      let maskH = height;

      if (masks.length === 1) {
        maskW = masks[0].width;
        maskH = masks[0].height;
        personScores = masks[0].getAsFloat32Array();
      } else if (masks.length >= 2) {
        const personIdx = labels.findIndex(
          (l) => l.includes('person') || l.includes('selfie') || l.includes('foreground'),
        );
        const chosenIdx = personIdx >= 0 ? personIdx : masks.length - 1;
        maskW = masks[chosenIdx].width;
        maskH = masks[chosenIdx].height;
        personScores = masks[chosenIdx].getAsFloat32Array();
      }

      if (personScores && personScores.length === maskW * maskH) {
        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        const cornerBg = estimateUniformCornerColor(data, width, height);

        let transparentCount = 0;
        let foregroundCount = 0;

        for (let y = 0; y < height; y++) {
          const my = Math.min(maskH - 1, Math.floor((y / height) * maskH));
          for (let x = 0; x < width; x++) {
            const mx = Math.min(maskW - 1, Math.floor((x / width) * maskW));
            const rawConf = personScores[my * maskW + mx];
            // Sharp yet smooth portrait alpha matte
            const alphaNorm = smoothstep(0.24, 0.72, rawConf);
            const idx = (y * width + x) * 4;
            const origAlpha = data[idx + 3] / 255;
            const finalAlpha = Math.round(origAlpha * alphaNorm * 255);

            if (finalAlpha < 20) transparentCount++;
            if (finalAlpha > 200) foregroundCount++;

            data[idx + 3] = finalAlpha;

            // Gentle fringe decontamination when studio backdrop color is uniform
            if (cornerBg && alphaNorm > 0.05 && alphaNorm < 0.92) {
              const inv = Math.max(0.32, alphaNorm);
              data[idx] = Math.max(0, Math.min(255, Math.round((data[idx] - cornerBg[0] * (1 - inv)) / inv)));
              data[idx + 1] = Math.max(0, Math.min(255, Math.round((data[idx + 1] - cornerBg[1] * (1 - inv)) / inv)));
              data[idx + 2] = Math.max(0, Math.min(255, Math.round((data[idx + 2] - cornerBg[2] * (1 - inv)) / inv)));
            }
          }
        }

        const totalPx = width * height;
        if (transparentCount > totalPx * 0.04 && foregroundCount > totalPx * 0.04) {
          ctx.putImageData(imgData, 0, 0);
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Gagal mengonversi hasil cutout ke PNG.'))),
              'image/png',
              1,
            );
          });
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile';
          const outFile = new File([blob], `${baseName}_cutout.png`, { type: 'image/png' });
          return { file: outFile, previewUrl: URL.createObjectURL(blob) };
        }
      }
    } finally {
      result.close();
    }
  } catch (err) {
    console.warn('Selfie segmentation fallback to uniform studio flood-fill:', err);
  }

  return removeSolidBackgroundToPng(file);
}

/**
 * Fallback uniform/studio background remover using inset-seeded flood-fill + feathering.
 * Inset seeding handles 1-4px borders/frames around pasfoto JPGs cleanly.
 */
export async function removeSolidBackgroundToPng(
  file: File,
  tolerance = 58,
): Promise<{ file: File; previewUrl: string }> {
  const drawable = await loadDrawableImage(file);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(drawable.width, drawable.height));
  const width = Math.max(1, Math.round(drawable.width * scale));
  const height = Math.max(1, Math.round(drawable.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    drawable.cleanup();
    throw new Error('Canvas 2D context tidak tersedia di browser.');
  }

  drawable.draw(ctx, width, height);
  drawable.cleanup();

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Sample perimeter pixels inset 6px (avoids 1-4px outer photo borders)
  const inset = Math.min(8, Math.max(2, Math.floor(Math.min(width, height) * 0.02)));
  const rawCoords: [number, number][] = [
    [inset, inset],
    [Math.floor(width * 0.25), inset],
    [Math.floor(width * 0.5), inset],
    [Math.floor(width * 0.75), inset],
    [width - 1 - inset, inset],
    [inset, Math.floor(height * 0.22)],
    [width - 1 - inset, Math.floor(height * 0.22)],
    [inset, Math.floor(height * 0.45)],
    [width - 1 - inset, Math.floor(height * 0.45)],
  ];
  const sampleCoords = rawCoords.filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < height);

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (const [x, y] of sampleCoords) {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 128) continue;
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  }

  if (rs.length === 0) {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal mengonversi gambar ke PNG transparan.'))),
        'image/png',
        1,
      );
    });
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile';
    const outFile = new File([blob], `${baseName}_cutout.png`, { type: 'image/png' });
    return { file: outFile, previewUrl: URL.createObjectURL(blob) };
  }

  const median = (arr: number[]) => {
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const bgR = median(rs);
  const bgG = median(gs);
  const bgB = median(bs);

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const colorDist = (pixelIdx: number) => {
    const i = pixelIdx * 4;
    if (data[i + 3] < 40) return 0;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const neighborDelta = (p1: number, p2: number) => {
    const i1 = p1 * 4;
    const i2 = p2 * 4;
    const dr = data[i1] - data[i2];
    const dg = data[i1 + 1] - data[i2 + 1];
    const db = data[i1 + 2] - data[i2 + 2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const gradientTolerance = tolerance * 1.38;

  const enqueueIfBg = (x: number, y: number, parentIdx: number | null) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    const dist = colorDist(p);
    const matchesSeed = dist <= tolerance;
    const matchesGradient =
      parentIdx !== null && dist <= gradientTolerance && neighborDelta(p, parentIdx) <= 18;

    if (matchesSeed || matchesGradient) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  // Seed at inset + edge lines so thin white/dark borders don't block the fill
  const seedRows = [0, Math.min(height - 1, inset)];
  const seedCols = [0, Math.min(width - 1, inset), width - 1, Math.max(0, width - 1 - inset)];
  for (const sy of seedRows) {
    for (let x = 0; x < width; x++) enqueueIfBg(x, sy, null);
  }
  for (const sx of seedCols) {
    for (let y = 0; y < height; y++) enqueueIfBg(sx, y, null);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;

    data[p * 4 + 3] = 0;

    if (x > 0) enqueueIfBg(x - 1, y, p);
    if (x < width - 1) enqueueIfBg(x + 1, y, p);
    if (y > 0) enqueueIfBg(x, y - 1, p);
    if (y < height - 1) enqueueIfBg(x, y + 1, p);
  }

  // Feather & decontaminate fringe pixels
  const featherLimit = tolerance * 1.65;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (visited[p]) continue;
      const hasTransparentNeighbor =
        visited[p - 1] || visited[p + 1] || visited[p - width] || visited[p + width];
      if (hasTransparentNeighbor) {
        const dist = colorDist(p);
        if (dist < featherLimit) {
          const factor = Math.max(
            0.08,
            Math.min(1, (dist - tolerance * 0.65) / (featherLimit - tolerance * 0.65)),
          );
          const idx = p * 4;
          data[idx + 3] = Math.round(data[idx + 3] * factor);
          const inv = Math.max(0.25, factor);
          data[idx] = Math.max(0, Math.min(255, Math.round((data[idx] - bgR * (1 - inv)) / inv)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round((data[idx + 1] - bgG * (1 - inv)) / inv)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((data[idx + 2] - bgB * (1 - inv)) / inv)));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal mengonversi gambar ke PNG transparan.'));
      },
      'image/png',
      1,
    );
  });

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile';
  const outFile = new File([blob], `${baseName}_cutout.png`, { type: 'image/png' });
  const previewUrl = URL.createObjectURL(blob);
  return { file: outFile, previewUrl };
}

/**
 * Resizes and compresses an uploaded profile image into a compact base64 Data URL
 * guaranteed to fit inside Firestore document & rule limits (<= maxDataUrlLength).
 */
export async function compressImageToDataUrl(
  file: File,
  maxDataUrlLength = 280000,
): Promise<string> {
  const drawable = await loadDrawableImage(file);
  try {
    const dimensionSteps = [640, 520, 420, 320];
    const qualitySteps = [0.86, 0.76, 0.66, 0.56];

    for (const maxDim of dimensionSteps) {
      const scale = Math.min(1, maxDim / Math.max(drawable.width, drawable.height));
      const width = Math.max(1, Math.round(drawable.width * scale));
      const height = Math.max(1, Math.round(drawable.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context tidak tersedia di browser.');
      }

      ctx.clearRect(0, 0, width, height);
      drawable.draw(ctx, width, height);

      const hasAlpha =
        file.type === 'image/png' || file.type === 'image/webp'
          ? canvasHasTransparency(ctx, width, height)
          : false;

      if (hasAlpha) {
        for (const q of qualitySteps) {
          const webpUrl = canvas.toDataURL('image/webp', q);
          if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= maxDataUrlLength) {
            return webpUrl;
          }
        }
        const pngUrl = canvas.toDataURL('image/png');
        if (pngUrl.length <= maxDataUrlLength) {
          return pngUrl;
        }
      }

      for (const q of qualitySteps) {
        const webpUrl = canvas.toDataURL('image/webp', q);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= maxDataUrlLength) {
          return webpUrl;
        }
        const jpegUrl = canvas.toDataURL('image/jpeg', q);
        if (jpegUrl.length <= maxDataUrlLength) {
          return jpegUrl;
        }
      }
    }

    throw new Error('Ukuran foto masih terlalu besar setelah kompresi. Coba pilih foto dengan resolusi lebih kecil.');
  } finally {
    drawable.cleanup();
  }
}
