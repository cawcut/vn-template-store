import { ShowcaseButton } from '../../../components/ShowcaseButton'
import {
  Button,
  Disclosure,
  DisclosurePanel,
  DisclosureGroup,
  Heading,
  Link,
} from 'react-aria-components'
import { ShowcasePage } from '../../../components/ShowcasePage'
import { useT } from '../../../i18n/runtime'
import './AboutPage.css'

export function HowToUsePage() {
  const tr = useT()
  const steps = [
    [
      tr('showcase.guide.installTitle'),
      <>
        <p>{tr('showcase.guide.install')}</p>
        <Link
          href="https://vlognow.me/download"
          target="_blank"
          rel="noopener noreferrer"
        >
          {tr('showcase.footer.downloadVN')}
        </Link>
      </>,
    ],
    [tr('showcase.guide.phoneTitle'), <p>{tr('showcase.guide.phone')}</p>],
    [tr('showcase.guide.desktopTitle'), <p>{tr('showcase.guide.desktop')}</p>],
    [tr('showcase.guide.createTitle'), <p>{tr('showcase.guide.create')}</p>],
    [tr('showcase.guide.exportTitle'), <p>{tr('showcase.guide.export')}</p>],
  ] as const
  const questions = [
    [
      'install',
      tr('showcase.guide.installQuestion'),
      tr('showcase.guide.installAnswer'),
    ],
    [
      'google-play',
      tr('showcase.guide.playQuestion'),
      tr('showcase.guide.playAnswer'),
    ],
    [
      'open',
      tr('showcase.guide.openQuestion'),
      tr('showcase.guide.openAnswer'),
    ],
    [
      'download',
      tr('showcase.guide.downloadQuestion'),
      tr('showcase.guide.downloadAnswer'),
    ],
    [
      'editing',
      tr('showcase.guide.editQuestion'),
      tr('showcase.guide.editAnswer'),
    ],
  ] as const
  return (
    <ShowcasePage
      breadcrumbs={[{ id: 'how-to-use', label: tr('showcase.guide.title') }]}
    >
      <article className="store-about-content">
        <h1>{tr('showcase.guide.heading')}</h1>
        <p className="store-guide-intro">{tr('showcase.guide.intro')}</p>
        <ol className="store-about-steps">
          {steps.map(([title, body], index) => (
            <li key={index}>
              <span className="store-about-step-number" aria-hidden="true">
                {index + 1}
              </span>
              <div className="store-about-step-card">
                <h3>{title}</h3>
                {body}
              </div>
            </li>
          ))}
        </ol>
        <section aria-labelledby="store-faq-heading">
          <h2 id="store-faq-heading">{tr('showcase.guide.faqTitle')}</h2>
          <p className="store-faq-description">
            {tr('showcase.guide.faqDescription')}
          </p>
          <DisclosureGroup
            className="store-faq"
            defaultExpandedKeys={['install']}
          >
            {questions.map(([id, question, answer]) => (
              <Disclosure key={id} id={id}>
                <Heading>
                  <Button slot="trigger">
                    {question}
                    <svg
                      aria-hidden="true"
                      className="store-faq-indicator"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </Button>
                </Heading>
                <DisclosurePanel>
                  <div className="store-faq-answer">
                    {answer.split('\n\n').map((block, index) =>
                      /^1\. /.test(block) ? (
                        <ol key={index}>
                          {block.split('\n').map((step, stepIndex) => (
                            <li key={stepIndex}>
                              {step.replace(/^\d+\. /, '')}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p key={index}>{block}</p>
                      )
                    )}
                  </div>
                  {(id === 'install' || id === 'google-play') && (
                    <Link
                      href="https://vlognow.me/download"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {tr('showcase.footer.downloadVN')}
                    </Link>
                  )}
                </DisclosurePanel>
              </Disclosure>
            ))}
          </DisclosureGroup>
        </section>
        <section
          className="store-guide-cta"
          aria-labelledby="store-guide-browse"
        >
          <h2 id="store-guide-browse">{tr('showcase.guide.browseTitle')}</h2>
          <p>{tr('showcase.guide.browseDescription')}</p>
          <ShowcaseButton href="/" size="lg" className="store-guide-browse">
            {tr('showcase.guide.browseAction')}
          </ShowcaseButton>
        </section>
      </article>
    </ShowcasePage>
  )
}
