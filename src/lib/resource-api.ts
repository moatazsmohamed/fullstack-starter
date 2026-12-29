// Stable public v1 wire contract; no internal database fields or localized overrides.
export type ResourceSummary = {
  slug: string;
  title: string;
  description: string;
};

export type ResourceListResponse =
  { resources: ResourceSummary[] } | { resources: []; error: 'resources_unavailable' };

export const RESOURCE_LIST_UNAVAILABLE = {
  resources: [],
  error: 'resources_unavailable',
} satisfies ResourceListResponse;

export function resourceListResponse(resources: readonly ResourceSummary[]): ResourceListResponse {
  return {
    resources: resources.map(({ slug, title, description }) => ({ slug, title, description })),
  };
}
