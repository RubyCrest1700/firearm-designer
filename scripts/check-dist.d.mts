// Types for scripts/check-dist.mjs, so check-dist-run.ts can import it under tsc.
export interface CheckDistResult {
  problems: string[];
  pages: string[];
  links: number;
  ogImages: number;
  sitemapUrls: number;
}
export function checkDist(options: { dist: string; site: string }): CheckDistResult;
export function report(result: CheckDistResult): { code: number; text: string };
