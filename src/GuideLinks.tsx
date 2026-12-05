import { canonicalPlatform } from './data';
import { FAQ_ALL, FAQ_HEADING, guideLinksFor } from './guides/picks';

/**
 * The builder summary's short list of the open platform's fit guides, under the home page's own heading. Nothing when
 * the platform has none. `modelId` is the model the build makes (the double-stack 9mm Glocks), whose guides come first.
 */
export function GuideLinks({ platformId, modelId }: { platformId: string; modelId?: string }) {
  const guides = guideLinksFor(platformId, canonicalPlatform, modelId);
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
