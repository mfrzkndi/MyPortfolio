/**
 * Client-side uniform background remover for portrait photos (e.g., studio / passport backgrounds).
 * Uses an edge-seeded BFS flood-fill from image borders + soft feathering along boundary pixels.
 */
export async function removeSolidBackgroundToPng(
  file: File,
  tolerance = 46,
): Promise<{ file: File; previewUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia di browser.');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Sample perimeter pixels to estimate the dominant background color
  const rawCoords: [number, number][] = [
    [2, 2],
    [width - 3, 2],
    [Math.floor(width / 2), 2],
    [2, Math.floor(height * 0.25)],
    [width - 3, Math.floor(height * 0.25)],
  ];
  const sampleCoords = rawCoords.filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < height);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [x, y] of sampleCoords) {
    const idx = (y * width + x) * 4;
    sumR += data[idx];
    sumG += data[idx + 1];
    sumB += data[idx + 2];
  }
  const bgR = sumR / Math.max(1, sampleCoords.length);
  const bgG = sumG / Math.max(1, sampleCoords.length);
  const bgB = sumB / Math.max(1, sampleCoords.length);

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const colorDist = (pixelIdx: number) => {
    const i = pixelIdx * 4;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const enqueueIfBg = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    if (colorDist(p) <= tolerance) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  // Seed flood-fill from top, left, and right borders (avoid bottom center where torso typically sits)
  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
  }
  for (let y = 0; y < height; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;

    // Clear pixel alpha
    data[p * 4 + 3] = 0;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x < width - 1) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y < height - 1) enqueueIfBg(x, y + 1);
  }

  // Soften 1px fringe adjacent to transparent background pixels
  const featherLimit = tolerance * 1.45;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (visited[p]) continue;
      const hasTransparentNeighbor =
        visited[p - 1] || visited[p + 1] || visited[p - width] || visited[p + width];
      if (hasTransparentNeighbor) {
        const dist = colorDist(p);
        if (dist < featherLimit) {
          const factor = Math.max(0, Math.min(1, (dist - tolerance * 0.7) / (featherLimit - tolerance * 0.7)));
          data[p * 4 + 3] = Math.round(data[p * 4 + 3] * factor);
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
