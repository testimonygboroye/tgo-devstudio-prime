/** Classify failures that invalidate a provider credential for the current routing attempt. */
export function isProviderWideFailure(httpStatus?: number): boolean {
  // Authentication/permission failures invalidate provider access. Quota, model and server
  // failures can be model-specific, so sibling models must still be attempted.
  return httpStatus === 401 || httpStatus === 403;
}


/** Eligibility is based on current enablement and lifecycle state only.
 * lastTestStatus is historical metadata and must never exclude a provider:
 * every selected provider/model is checked live during the current request.
 */
export function isProviderEligibleForLiveRouting(provider: {
  enabled?: boolean;
  archivedAt?: unknown;
  disabledAt?: unknown;
}): boolean {
  return provider.enabled === true && !provider.archivedAt && !provider.disabledAt;
}
