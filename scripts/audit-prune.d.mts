export const RETENTION_DAYS: 90;
export function validateAuditPruneTarget(connectionString: string, nodeEnv?: string): string;
export function pruneAudit(
  connectionString: string,
  options?: { apply?: boolean; nodeEnv?: string },
): Promise<number>;
