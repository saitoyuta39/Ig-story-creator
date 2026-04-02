function toHex(n: number): string {
  const x = Math.max(0, Math.min(255, Math.round(n)));
  return x.toString(16).padStart(2, "0");
}

/**
 * 画像から代表色を 1〜3 色（HEX）で推定（クライアントのみ）
 */
export function sampleImageDominantColors(blob: Blob): Promise<string[]> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("sampleImageDominantColors requires browser"));
      return;
    }

    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const w = 48;
        const h = 86;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error("no 2d context"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;

        let r = 0,
          g = 0,
          b = 0,
          n = 0;
        const samples: { r: number; g: number; b: number }[] = [];
        const step = 4 * 6;
        for (let i = 0; i < data.length; i += step) {
          const rr = data[i];
          const gg = data[i + 1];
          const bb = data[i + 2];
          r += rr;
          g += gg;
          b += bb;
          n++;
          samples.push({ r: rr, g: gg, b: bb });
        }

        const avg = `#${toHex(r / n)}${toHex(g / n)}${toHex(b / n)}`;

        const corners = [
          samples[0],
          samples[Math.floor(samples.length / 2)],
          samples[samples.length - 1],
        ].filter(Boolean);

        const uniq: string[] = [avg];
        for (const c of corners) {
          const hex = `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
          if (!uniq.includes(hex)) uniq.push(hex);
          if (uniq.length >= 3) break;
        }

        URL.revokeObjectURL(url);
        resolve(uniq);
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load failed"));
    };
    img.src = url;
  });
}
