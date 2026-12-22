/**
 * Share links that show a picture card on Reddit, Discord and in texts (worker/src/share.js).
 * The community builds Worker, on our own domain. Until it answers, Copy link falls back to plain ?b= links.
 */
export const SHARE_BASE = 'https://share.dropinbuilds.com';

/**
 * Address of the community builds and price alerts API (worker/). The same Worker as SHARE_BASE: our own
 * domain rather than its workers.dev address, which ad blockers and work networks sometimes block and which
 * carries the Cloudflare account name. Empty would run community features in preview mode.
 */
export const COMMUNITY_API = SHARE_BASE;

/**
 * The one inline script, in index.html's <head>: when the address opens another page (a ?b= share link, #build,
 * #saved and so on), only the header of the pre-built home page (scripts/prerender-home.tsx) shows until the app
 * draws the right page. The class hides the rest (styles.css). The header isn't there yet when this runs, so it
 * watches the page arrive and takes the "current page" mark off Home's link as that link is added: the browser runs
 * a MutationObserver before it paints what it was told about. It looks only inside the pre-built page, so the app's
 * own header keeps its mark. At Home's addresses it does nothing. The policy below allows exactly this text by its
 * hash; vite.config.ts stops the build if the two disagree.
 */
export const ROUTE_SCRIPT = "if(/[?&]b=/.test(location.search)||/^#(build|saved|community|featured|compare)$/.test(location.hash)){let d=document,h=d.documentElement;h.classList.add('app-route');new MutationObserver((_,o)=>{let a=d.querySelector('[data-prebuilt] .nav-link.active');if(a){a.classList.remove('active');a.removeAttribute('aria-current')}if(a||d.readyState!='loading')o.disconnect()}).observe(h,{childList:true,subtree:true})}";
export const ROUTE_SCRIPT_HASH = 'sha256-EGa4N5/iYs66dsg3L03uaDZYba+l/El1BC/77Roqofk=';

/**
 * Content Security Policy for every page (the builder and the FAQ pages). GitHub Pages can't send headers,
 * so it goes in a <meta> tag at build time. It lets pages load code only from this site and Cloudflare's
 * visit counter (plus the one inline script above), and talk only to our own API, which stops injected scripts
 * from running or sending data anywhere. Add a host here before the site uses a new outside script or API.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' '${ROUTE_SCRIPT_HASH}' https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${SHARE_BASE} https://cloudflareinsights.com`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');
