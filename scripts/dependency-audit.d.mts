export type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical';
export type AuditSummary = {
  total: number;
  counts: Record<Severity, number>;
  packages: { name: string; severity: Severity; direct: boolean }[];
};
export function summarizeAudit(raw: string, exitCode: number | null): AuditSummary;
export function printAudit(report: AuditSummary): void;
