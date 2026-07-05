export function sanitizeControlText(value: string): string {
  return value
    .split("")
    .map((character) => escapeControlCharacter(character))
    .join("");
}

export function escapeUnsafeDisplayText(
  value: string,
  options: { escapeEdgeSpaces: boolean },
): string {
  const characters = Array.from(value);
  const firstNonSpace = characters.findIndex((character) => character !== " ");
  const lastNonSpace = characters.findLastIndex((character) => character !== " ");
  return characters
    .map((character, index) => {
      if (
        options.escapeEdgeSpaces &&
        character === " " &&
        (firstNonSpace === -1 || index < firstNonSpace || index > lastNonSpace)
      ) {
        return "\\u0020";
      }
      if (character === "\\") {
        return "\\\\";
      }
      if (character === "\n") {
        return "\\n";
      }
      if (character === "\r") {
        return "\\r";
      }
      if (character === "\t") {
        return "\\t";
      }
      return escapeControlCharacter(character);
    })
    .join("");
}

function escapeControlCharacter(character: string): string {
  const codePoint = character.codePointAt(0)!;
  const isUnsafeControl = isUnsafeControlCodePoint(codePoint);
  return isUnsafeControl ? `\\u${codePoint.toString(16).padStart(4, "0")}` : character;
}

function isUnsafeControlCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= 0 && codePoint <= 8) ||
    codePoint === 11 ||
    codePoint === 12 ||
    codePoint === 13 ||
    (codePoint >= 14 && codePoint <= 31) ||
    codePoint === 127 ||
    (codePoint >= 128 && codePoint <= 159)
  );
}
