import { ShowcasePage } from '../../../components/ShowcasePage'
import { useT } from '../../../i18n/runtime'
import './AboutPage.css'

export function AboutPage() {
  const tr = useT()
  return (
    <ShowcasePage
      className="store-about"
      breadcrumbs={[{ id: 'about', label: tr('showcase.about.title') }]}
    >
      <article className="store-about-content">
        <h1>{tr('showcase.about.title')}</h1>
        <p>{tr('showcase.about.intro')}</p>
        <section aria-labelledby="store-about-how">
          <h2 id="store-about-how">{tr('showcase.about.how')}</h2>
          <ol className="store-about-steps">
            <li>
              <span className="store-about-step-number" aria-hidden="true">
                1
              </span>
              <div className="store-about-step-card">
                <h3>{tr('showcase.about.discoverTitle')}</h3>
                <p>{tr('showcase.about.discover')}</p>
              </div>
            </li>
            <li>
              <span className="store-about-step-number" aria-hidden="true">
                2
              </span>
              <div className="store-about-step-card">
                <h3>{tr('showcase.about.openTitle')}</h3>
                <p>{tr('showcase.about.open')}</p>
              </div>
            </li>
            <li>
              <span className="store-about-step-number" aria-hidden="true">
                3
              </span>
              <div className="store-about-step-card">
                <h3>{tr('showcase.about.createTitle')}</h3>
                <p>{tr('showcase.about.create')}</p>
              </div>
            </li>
          </ol>
        </section>
        <section aria-labelledby="store-about-notes">
          <h2 id="store-about-notes">{tr('showcase.about.notesTitle')}</h2>
          <p>{tr('showcase.about.notes')}</p>
        </section>
      </article>
    </ShowcasePage>
  )
}
