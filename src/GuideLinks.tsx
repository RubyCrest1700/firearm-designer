import { canonicalPlatform } from './data';
import { FAQ_ALL, FAQ_HEADING, guideLinksFor } from './guides/picks';

/** The builder summary's short list of the open platform's fit guides, under the home page's own heading. Nothing when the platform has none. */
export function GuideLinks({ platformId }: { platformId: string }) {
  const guides = guideLinksFor(platformId, canonicalPlatform);
  if (!guides.length) return null;
  return (
    <section className="card">
      <h2 className="card-title">{FAQ_HEADING}</h2>
      <ul className="faq-links">
        {guides.map((g) => <li key={g.slug}><a href={`./faq/${g.slug}/`}>{g.h1}</a></li>)}
      </ul>
      <a className="link" href="./faq/">{FAQ_ALL}</a>
    </section>
  );
}
