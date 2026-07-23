import type { DecodedPng } from "./visualPngDecoder.js";

export { decodePng } from "./visualPngDecoder.js";

export function luminance([red, green, blue]: [number, number, number]): number {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

type PixelStats = {
  coarseColors: number;
  darkText: number;
  nonWhite: number;
  total: number;
  warningHighlight: number;
};

export function summarizePixels(image: DecodedPng): PixelStats {
  const coarseColors = new Set<string>();
  let total = 0;
  let nonWhite = 0;
  let darkText = 0;
  let warningHighlight = 0;

  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }

    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    total += 1;
    coarseColors.add(`${Math.floor(red / 16)}:${Math.floor(green / 16)}:${Math.floor(blue / 16)}`);

    if (red < 245 || green < 245 || blue < 245) {
      nonWhite += 1;
    }
    if (red < 100 && green < 110 && blue < 130) {
      darkText += 1;
    }
    if (red > 180 && green > 140 && green > blue && red >= green) {
      warningHighlight += 1;
    }
  }

  return {
    coarseColors: coarseColors.size,
    darkText,
    nonWhite,
    total,
    warningHighlight,
  };
}
