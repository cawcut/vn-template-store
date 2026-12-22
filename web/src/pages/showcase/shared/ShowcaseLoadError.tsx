import { useT } from '../../../i18n/runtime'

import type { ReactNode } from 'react'
import { CircleAlert, WifiOff } from 'lucide-react'
import type { ShowcaseLoadFailure } from '../../../api/networkError'
import EmptyResult from '../../../components/EmptyResult'
import { Icon } from '../../../components/Icon'

export function ShowcaseLoadError({
  onRetry,
  icon,
  failure,
}: {
  onRetry: () => void
  icon?: ReactNode
  failure?: ShowcaseLoadFailure
}) {
  const tr = useT()

  const offline = failure === 'offline'
  return (
    <EmptyResult
      className="showcase-load-error"
      role="alert"
      icon={icon ?? <Icon icon={offline ? WifiOff : CircleAlert} />}
      title={
        offline
          ? tr('common.error.networkError')
          : tr('common.error.couldnTLoad')
      }
      description={
        offline
          ? tr('common.error.pleaseCheckYourConnection')
          : tr('common.error.checkYourConnectionOrTryAgainInAMoment')
      }
      action={{ label: tr('common.actions.tryAgain'), onPress: onRetry }}
    />
  )
}
