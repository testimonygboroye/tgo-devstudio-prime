import { describe, expect, it } from '@jest/globals';
import { ensureRequiredLegalFooterLinks } from '../footerLinks';

describe('required public footer links', () => {
  it('keeps every legal and privacy route available in a customised footer', () => {
    const result = ensureRequiredLegalFooterLinks([
      { title: 'Contact', links: [{ label: 'Contact', href: '/contact' }] },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].links.map((link) => link.href)).toEqual([
      '/contact',
      '/privacy-policy',
      '/terms-of-service',
      '/usage-policy',
      '/accessibility',
      '/data-deletion',
    ]);
  });

  it('does not duplicate legal links already configured by the Founder', () => {
    const result = ensureRequiredLegalFooterLinks([
      { title: 'Legal', links: [{ label: 'Privacy', href: '/privacy-policy' }] },
    ]);

    expect(result[0].links.filter((link) => link.href === '/privacy-policy')).toHaveLength(1);
    expect(result[0].links.map((link) => link.href)).toContain('/data-deletion');
  });

  it('provides a legal section when no footer sections are configured', () => {
    expect(ensureRequiredLegalFooterLinks([])).toEqual([
      {
        title: 'Legal',
        links: [
          { label: 'Privacy Policy', href: '/privacy-policy' },
          { label: 'Consumer Terms', href: '/terms-of-service' },
          { label: 'Usage Policy', href: '/usage-policy' },
          { label: 'Accessibility Statement', href: '/accessibility' },
          { label: 'Data Deletion Requests', href: '/data-deletion' },
        ],
      },
    ]);
  });
});
