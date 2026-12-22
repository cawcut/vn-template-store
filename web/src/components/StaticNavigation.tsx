/** Crawlable navigation for the non-JavaScript document without changing enhanced UI. */
export function StaticNavigation({
  label,
  links,
}: {
  label: string
  links: { href: string; label: string }[]
}) {
  const escape = (value: string) =>
    value.replace(
      /[&<>"']/g,
      (character) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[character]!
    )
  return (
    <noscript
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `<nav aria-label="${escape(label)}">${links.map((link) => `<a href="${escape(link.href)}">${escape(link.label)}</a>`).join(' ')}</nav>`,
      }}
    />
  )
}
