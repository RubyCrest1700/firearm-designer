// Runs the built-site check (scripts/check-dist.mjs) on dist/, last in `npm run build`, with the site address the pages
// are rendered with. Exits 1 on any problem, which stops the build (and so the deploy).
import { SITE } from '../src/guides/render';
import { checkDist, report } from './check-dist.mjs';

const { code, text } = report(checkDist({ dist: 'dist', site: SITE }));
(code === 0 ? console.log : console.error)(text);
process.exitCode = code;
