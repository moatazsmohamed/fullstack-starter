export type Finding = { rule: string; line: number };
export function scanText(path: string, source: string): Finding[];
export function scanTracked(root: string): {
  inspected: number;
  skippedBinary: number;
  findings: (Finding & { path: string })[];
};
export function safeFinding(finding: Finding & { path: string }): string;
