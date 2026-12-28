export type ResourceStatus = 'published' | 'draft' | 'archived';
export type ResourceStatusAction = 'publish' | 'archive' | 'restore';

export const publicResourceWhere = { status: 'published' } as const;
export const resourceStatusLabels: Record<ResourceStatus, string> = {
  published: 'منشور',
  draft: 'مسودة',
  archived: 'مؤرشف',
};

// The route applies the allowed prior states in the atomic database predicate.
// Restoration is intentionally private until the admin chooses Publish.
export const resourceTransitions = {
  publish: { from: ['draft'], to: 'published', message: 'published' },
  archive: { from: ['draft', 'published'], to: 'archived', message: 'archived' },
  restore: { from: ['archived'], to: 'draft', message: 'restored' },
} as const satisfies Record<
  ResourceStatusAction,
  { from: readonly ResourceStatus[]; to: ResourceStatus; message: string }
>;

export function canTransition(status: ResourceStatus, action: ResourceStatusAction): boolean {
  return (resourceTransitions[action].from as readonly ResourceStatus[]).includes(status);
}
