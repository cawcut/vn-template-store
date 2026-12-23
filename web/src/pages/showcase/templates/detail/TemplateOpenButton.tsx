import { ShowcaseButton } from '../../../../components/ShowcaseButton'
import type { TemplateDetail } from '../../../../api/showcase'
import { storefrontRequestPath } from '../../../../api/showcase'
import { useT } from '../../../../i18n/runtime'
export function TemplateOpenButton({
  detail,
  className,
  onOpen,
}: {
  detail?: TemplateDetail
  className: string
  onOpen: (event: { preventDefault: () => void }) => void
}) {
  const tr = useT()
  return detail ? (
    <ShowcaseButton
      size="lg"
      fullWidth
      className={`showcase-app-open ${className}`}
      href={detail.app_link}
      onClick={onOpen}
      onPress={() => {
        void fetch(
          storefrontRequestPath(
            `/vnflow/api/v1/public/template/apply/${detail.id}`
          ),
          {
            method: 'POST',
            keepalive: true,
          }
        ).catch(() => {})
      }}
    >
      {tr('showcase.app.openInVN')}
    </ShowcaseButton>
  ) : null
}
