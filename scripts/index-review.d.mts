export function validateIndexReviewTarget(
  connectionString: string,
  nodeEnv?: string,
): {
  url: string;
  name: string;
};
export type PlanSummary = {
  cost: number;
  localBlocks: number;
  actualRows: number;
  indexes: string[];
};
export function hasMaterialBenefit(before: PlanSummary, after: PlanSummary): boolean;
export function reviewIndexes(connectionString: string, nodeEnv?: string): Promise<string[]>;
