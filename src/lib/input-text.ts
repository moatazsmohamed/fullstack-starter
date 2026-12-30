/** Reject C0/C1 controls and isolated UTF-16 surrogates, not Arabic or other scripts. */
export function isInputControl(char: string, multiline = false): boolean {
  const code = char.codePointAt(0)!;
  return (
    (code < 32 && !(multiline && [9, 10, 13].includes(code))) ||
    (code >= 127 && code <= 159) ||
    (code >= 0xd800 && code <= 0xdfff)
  );
}

export function hasInputControl(value: string, multiline = false): boolean {
  return Array.from(value).some((char) => isInputControl(char, multiline));
}

/** Bound by UTF-16 units, like maxlength, without returning half of an astral character. */
export function truncateInput(value: string, maxLength: number): string {
  let result = '';
  for (const char of value) {
    if (result.length + char.length > maxLength) break;
    result += char;
  }
  return result;
}
