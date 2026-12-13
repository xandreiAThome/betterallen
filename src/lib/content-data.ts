/**
 * Build-time bridge between the colocated content tree and Astro
 * pages (T6, #32). Server-only: pages call this from frontmatter /
 * `getStaticPaths`, never from a browser bundle.
 *
 * - `getContent()` runs T3 discovery over `content/` once per build
 *   and caches the result (module state is per-build in Astro).
 * - Markdown bodies and colocated images are exposed through Vite
 *   globs so Astro's own pipeline renders Markdown and optimizes
 *   images (`astro:assets` / `<Image>`), with no `public/images`
 *   string paths.
 * - About-page YAML and the English UI dictionary are read from
 *   their existing files here (single source of truth, no copies);
 *   validating the About YAML is out of T6 scope — the content
 *   layer schemas cover categories/documents/places/listings.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import yaml from 'js-yaml';
import type { ImageMetadata, MDXContent } from 'astro';
import { discoverContent, type DiscoveredContent } from './content';

const contentRoot = join(process.cwd(), 'content');

let cached: Promise<DiscoveredContent> | undefined;

export function getContent(): Promise<DiscoveredContent> {
  cached ??= discoverContent(contentRoot).then(content => {
    for (const warning of content.warnings) {
      console.warn(`[content] ${warning}`);
    }
    return content;
  });
  return cached;
}

// ---------------------------------------------------------------------------
// Colocated images -> astro:assets metadata
// ---------------------------------------------------------------------------

const imageModules = import.meta.glob<{ default: ImageMetadata }>(
  '../../content/**/images/*.{jpg,jpeg,png,webp,avif,gif}',
  { eager: true }
);

function imageMap(): Map<string, ImageMetadata> {
  const map = new Map<string, ImageMetadata>();
  for (const [key, mod] of Object.entries(imageModules)) {
    const marker = 'content/';
    const at = key.indexOf(marker);
    if (at !== -1) map.set(key.slice(at), mod.default);
  }
  return map;
}

/**
 * Resolve a colocated image reference (`./images/caba.jpg`, relative
 * to a Category/listing folder given as a path under `content/`, e.g.
 * `tourism/beaches-resorts`) to build-optimized image metadata.
 * External http(s) images and missing files return `undefined`;
 * callers fall back to a plain `<img>` / no image.
 */
export function resolveContentImage(
  contentRelativeDir: string,
  imageRef: string | undefined
): ImageMetadata | undefined {
  if (!imageRef || /^https?:\/\//.test(imageRef)) return undefined;
  const clean = imageRef.replace(/^\.\//, '');
  return imageMap().get(`content/${contentRelativeDir}/${clean}`);
}

// ---------------------------------------------------------------------------
// Markdown bodies -> Astro Content components
// ---------------------------------------------------------------------------

interface MarkdownModule {
  Content: MDXContent;
}

const markdownModules = import.meta.glob<MarkdownModule>(
  '../../content/**/*.md',
  { eager: true }
);

function markdownMap(): Map<string, MDXContent> {
  const map = new Map<string, MDXContent>();
  for (const [key, mod] of Object.entries(markdownModules)) {
    const marker = 'content/';
    const at = key.indexOf(marker);
    if (at !== -1) map.set(key.slice(at), mod.Content);
  }
  return map;
}

/**
 * Astro `<Content />` component for a discovered file
 * (`services/business/secure-a-business-permit.md`, relative to the
 * content root), or `undefined` when the file has no component.
 */
export function markdownContentFor(file: string): MDXContent | undefined {
  return markdownMap().get(`content/${file}`);
}

// ---------------------------------------------------------------------------
// About-page data + English UI dictionary (existing files, read once)
// ---------------------------------------------------------------------------

export interface AboutAllenData {
  name: string;
  province: string;
  region: string;
  description: string;
  history: string;
  geography: string;
  card_description: string;
  stats: Array<{
    label: string;
    value: string;
    sublabel?: string;
    asOf?: string;
    icon: string;
  }>;
  timeline: Array<{ year: string; event: string }>;
}

export interface AboutBetterGovData {
  name: string;
  tagline: string;
  url: string;
  description: string;
  mission: string;
  why: string;
  card_description: string;
  benefits: Array<{ audience: string; description: string; icon: string }>;
}

async function loadYamlFile<T>(relativePath: string): Promise<T> {
  const raw = await readFile(join(process.cwd(), relativePath), 'utf8');
  return yaml.load(raw) as T;
}

let aboutAllen: Promise<AboutAllenData> | undefined;
let aboutBetterGov: Promise<AboutBetterGovData> | undefined;

export function getAboutAllen(): Promise<AboutAllenData> {
  aboutAllen ??= loadYamlFile<AboutAllenData>('src/data/about_allen.yaml');
  return aboutAllen;
}

export function getAboutBetterGov(): Promise<AboutBetterGovData> {
  aboutBetterGov ??= loadYamlFile<AboutBetterGovData>(
    'src/data/about_bettergov.yaml'
  );
  return aboutBetterGov;
}

export interface UiStrings {
  site_name: string;
  hero: {
    title: string;
    subtitle: string;
    browse_services: string;
    contact_us: string;
    popular_services: string;
    search_service: string;
    search_placeholder: string;
    no_results: string;
  };
  governmentActivity: { title: string; description: string };
  footer: { copyright: string };
  navbar: Record<string, string>;
}

let ui: Promise<UiStrings> | undefined;

export function getUiStrings(): Promise<UiStrings> {
  ui ??= loadYamlFile<UiStrings>('public/locales/en/common.json').catch(
    async () => {
      const raw = await readFile(
        join(process.cwd(), 'public/locales/en/common.json'),
        'utf8'
      );
      return JSON.parse(raw) as UiStrings;
    }
  );
  return ui;
}
