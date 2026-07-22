import type { DecodedPng } from "./visualPngDecoder.js";

export { decodePng } from "./visualPngDecoder.js";

export function rgbTriplet(value: string): [number, number, number] {
  const match = value.match(/^rgb\((?<red>\d+),\s*(?<green>\d+),\s*(?<blue>\d+)\)$/u);
  const red = match?.groups?.red;
  const green = match?.groups?.green;
  const blue = match?.groups?.blue;
  if (!red || !green || !blue) {
    throw new Error(`Expected computed rgb() color, got: ${value}`);
  }
  return [Number.parseInt(red, 10), Number.parseInt(green, 10), Number.parseInt(blue, 10)];
}

export function luminance([red, green, blue]: [number, number, number]): number {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

type PixelStats = {
  blueAccent: number;
  coarseColors: number;
  darkText: number;
  greenStatus: number;
  lightForeground: number;
  nonWhite: number;
  total: number;
  warningHighlight: number;
  warmFolder: number;
};

export function summarizePixels(image: DecodedPng): PixelStats {
  const coarseColors = new Set<string>();
  let total = 0;
  let nonWhite = 0;
  let darkText = 0;
  let blueAccent = 0;
  let greenStatus = 0;
  let lightForeground = 0;
  let warmFolder = 0;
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
    if (blue > red + 15 && blue > green + 5 && blue > 120) {
      blueAccent += 1;
    }
    if (green > red * 1.4 && green > blue * 1.4 && green > 110) {
      greenStatus += 1;
    }
    if (
      red > 180 &&
      green > 180 &&
      blue > 180 &&
      Math.max(red, green, blue) - Math.min(red, green, blue) < 35
    ) {
      lightForeground += 1;
    }
    if (red > 170 && green > 110 && green < 210 && blue < 130) {
      warmFolder += 1;
    }
    if (red > 180 && green > 140 && green > blue && red >= green) {
      warningHighlight += 1;
    }
  }

  return {
    blueAccent,
    coarseColors: coarseColors.size,
    darkText,
    greenStatus,
    lightForeground,
    nonWhite,
    total,
    warningHighlight,
    warmFolder,
  };
}
