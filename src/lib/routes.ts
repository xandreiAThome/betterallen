/**
 * Route manifest for the Astro pages (T6, #32).
 *
 * Pure functions over the discovered colocated content
 * (`src/lib/content/`): given the published categories, Service
 * Documents, Places, and Government Listings, this module names every
 * published URL and redirect. Pages build their `getStaticPaths` from
 * the same helpers so the built site and the parity tests share one
 * definition of "what is published". Unpublished draft categories
 * (discovery `drafts`) are excluded from published URLs.
 */
import type {
  Category,
  DiscoveredContent,
  LegislativeOfficial,
} from './content';

export function serviceDocumentUrl(categorySlug: string, slug: string): string {
  return `/services/${categorySlug}/${slug}`;
}

export function placeUrl(categorySlug: string, slug: string): string {
  return `/tourism/${categorySlug}/${slug}`;
}

export interface RouteRedirect {
  from: string;
  to: string;
}

export interface RouteManifest {
  /** Every published page URL (no trailing slash, except home). */
  publishedUrls: string[];
  /** Former layout URLs that now redirect (Astro `redirects` config). */
  redirects: RouteRedirect[];
  /** Draft category URLs — deliberately unpublished (no route). */
  draftUrls: string[];
}

export const ROUTE_REDIRECTS: RouteRedirect[] = [
  { from: '/government', to: '/government/elected-officials' },
  { from: '/about', to: '/about/allen' },
];

const categoriesIn = (
  content: DiscoveredContent,
  section: Category['section']
) => content.categories.filter(c => c.section === section);

export function buildRouteManifest(content: DiscoveredContent): RouteManifest {
  const urls: string[] = ['/', '/services'];

  for (const category of categoriesIn(content, 'services')) {
    urls.push(`/services/${category.slug}`);
  }
  for (const doc of content.serviceDocuments) {
    if (doc.section === 'services') {
      urls.push(serviceDocumentUrl(doc.categorySlug, doc.slug));
    }
  }

  urls.push('/tourism');
  for (const category of categoriesIn(content, 'tourism')) {
    urls.push(`/tourism/${category.slug}`);
  }
  for (const place of content.places) {
    urls.push(placeUrl(place.categorySlug, place.slug));
  }

  urls.push(
    '/government/elected-officials',
    '/government/elected-officials/committees',
    '/government/municipal-offices',
    '/government/barangays',
    '/government/hotlines',
    '/about/allen',
    '/about/bettergov',
    '/contact'
  );

  return {
    publishedUrls: urls,
    redirects: ROUTE_REDIRECTS,
    draftUrls: content.drafts.map(d => `/${d.section}/${d.slug}`),
  };
}

// ---------------------------------------------------------------------------
// Content lookup helpers shared by pages
// ---------------------------------------------------------------------------

export function categoriesForSection(
  content: DiscoveredContent,
  section: Category['section']
): Category[] {
  return categoriesIn(content, section);
}

export function serviceCategory(content: DiscoveredContent, slug: string) {
  return content.categories.find(
    c => c.section === 'services' && c.slug === slug
  );
}

export function tourismCategory(content: DiscoveredContent, slug: string) {
  return content.categories.find(
    c => c.section === 'tourism' && c.slug === slug
  );
}

export function documentsForCategory(
  content: DiscoveredContent,
  categorySlug: string
) {
  return content.serviceDocuments
    .filter(d => d.section === 'services' && d.categorySlug === categorySlug)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function placesForCategory(
  content: DiscoveredContent,
  categorySlug: string
) {
  return content.places.filter(p => p.categorySlug === categorySlug);
}

export function governmentListing(
  content: DiscoveredContent,
  kind: string,
  categorySlug?: string
) {
  return content.governmentListings.find(
    l =>
      l.kind === kind &&
      (categorySlug === undefined || l.categorySlug === categorySlug)
  );
}

// ---------------------------------------------------------------------------
// Municipal committees (derived from legislative committee_* arrays,
// as the pre-Astro MunicipalCommittees page did)
// ---------------------------------------------------------------------------

export interface CommitteeMember {
  name: string;
  role: string;
}

export interface Committee {
  committee: string;
  chairperson: string;
  members: CommitteeMember[];
}

export function deriveCommittees(
  officials: LegislativeOfficial[]
): Committee[] {
  const byName = new Map<string, Committee>();
  const ensure = (committee: string): Committee => {
    let entry = byName.get(committee);
    if (!entry) {
      entry = { committee, chairperson: 'TBA', members: [] };
      byName.set(committee, entry);
    }
    return entry;
  };

  for (const official of officials) {
    for (const committee of official.committee_chair ?? []) {
      ensure(committee).chairperson = official.name;
    }
  }
  for (const official of officials) {
    for (const committee of official.committee_vice_chair ?? []) {
      ensure(committee).members.push({
        name: official.name,
        role: 'Vice Chairperson',
      });
    }
    for (const committee of official.committee_member ?? []) {
      ensure(committee).members.push({ name: official.name, role: 'Member' });
    }
  }

  return [...byName.values()].sort((a, b) =>
    a.committee.localeCompare(b.committee)
  );
}
