import type { PublicSiteFooterSection } from './types';

const requiredLegalLinks: PublicSiteFooterSection['links'] = [
  { label: 'Privacy Policy', href: '/privacy-policy' },
  { label: 'Consumer Terms', href: '/terms-of-service' },
  { label: 'Usage Policy', href: '/usage-policy' },
  { label: 'Accessibility Statement', href: '/accessibility' },
  { label: 'Data Deletion Requests', href: '/data-deletion' },
];

/**
 * Keep mandatory legal and privacy routes reachable even when the Founder
 * customises the optional footer navigation sections.
 */
export function ensureRequiredLegalFooterLinks(
  sections: PublicSiteFooterSection[],
): PublicSiteFooterSection[] {
  const existingHrefs = new Set(sections.flatMap((section) => section.links.map((link) => link.href)));
  const missingLinks = requiredLegalLinks.filter((link) => !existingHrefs.has(link.href));

  if (!missingLinks.length) return sections;
  if (!sections.length) return [{ title: 'Legal', links: missingLinks }];

  const lastIndex = sections.length - 1;
  return sections.map((section, index) => index === lastIndex
    ? { ...section, links: [...section.links, ...missingLinks] }
    : section);
}
