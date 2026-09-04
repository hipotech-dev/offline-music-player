/**
 * Samples a soft ambient color from an artwork image by downscaling it to a
 * single pixel on a canvas and reading the average color back out. This
 * powers the Now Playing screen's signature "light spilling from the
 * cover" background glow — entirely local, no network, negligible cost.
 */
export async function sampleAmbientColor(imageUrl: string): Promise<string | null> {
  try {
    const img = await loadImage(imageUrl);
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return null;
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}
