import { Building2 } from 'lucide-react';
import { officeIcons } from '../lib/officeIcons';

/**
 * Server-rendered icon for a municipal office slug, using the
 * pre-Astro slug->icon map. Offices without a mapped slug fall back
 * to Building2 (as the old MunicipalOffices page did).
 */
export default function OfficeIcon({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const Icon = officeIcons[slug] ?? Building2;
  return <Icon className={className} aria-hidden="true" />;
}
