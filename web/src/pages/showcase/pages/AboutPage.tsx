import { ShowcaseButton } from '../../../components/ShowcaseButton'
import { Sparkles, Eye, Clapperboard } from 'lucide-react'
import { Link } from 'react-aria-components'
import { ShowcasePage } from '../../../components/ShowcasePage'
import { useT, useRichT } from '../../../i18n/runtime'
import './AboutPage.css'

export function AboutPage() {
  const tr = useT()
  const rich = useRichT()
  return (
    <ShowcasePage
      breadcrumbs={[{ id: 'about', label: tr('showcase.about.title') }]}
    >
      <article className="store-about-content">
        <h1>{tr('showcase.about.heading')}</h1>
        <p className="store-about-lead">{tr('showcase.about.intro')}</p>
        <section className="store-about-story">
          <h2>{tr('showcase.about.storyTitle')}</h2>
          <p>{tr('showcase.about.story')}</p>
        </section>
        <div className="store-about-values">
          <section>
            <div className="store-about-value-heading">
              <Sparkles
                className="store-about-value-icon"
                aria-hidden="true"
                size={22}
              />
              <h2>{tr('showcase.about.inspirationTitle')}</h2>
            </div>
            <p>{tr('showcase.about.inspiration')}</p>
          </section>
          <section>
            <div className="store-about-value-heading">
              <Eye
                className="store-about-value-icon"
                aria-hidden="true"
                size={22}
              />
              <h2>{tr('showcase.about.previewTitle')}</h2>
            </div>
            <p>{tr('showcase.about.preview')}</p>
          </section>
          <section>
            <div className="store-about-value-heading">
              <Clapperboard
                className="store-about-value-icon"
                aria-hidden="true"
                size={22}
              />
              <h2>{tr('showcase.about.personalTitle')}</h2>
            </div>
            <p>{tr('showcase.about.personal')}</p>
          </section>
        </div>
        <section aria-labelledby="store-license">
          <h2 id="store-license">{tr('showcase.about.licenseTitle')}</h2>
          <p>
            {rich('showcase.about.license', {
              license: (chunks) => (
                <Link
                  href="https://github.com/cawcut/vn-template-store/blob/main/LICENSE"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </section>
        <section
          className="store-guide-cta"
          aria-labelledby="store-about-browse"
        >
          <h2 id="store-about-browse">{tr('showcase.guide.browseTitle')}</h2>
          <p>{tr('showcase.guide.browseDescription')}</p>
          <div className="store-about-cta-actions">
            <ShowcaseButton href="/" size="lg" className="store-guide-browse">
              {tr('showcase.guide.browseAction')}
            </ShowcaseButton>
            <ShowcaseButton href="/how-to-use" variant="secondary">
              {tr('showcase.guide.title')}
            </ShowcaseButton>
          </div>
        </section>
      </article>
    </ShowcasePage>
  )
}
