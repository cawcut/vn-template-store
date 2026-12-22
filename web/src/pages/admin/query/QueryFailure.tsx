import { CircleAlert, WifiOff } from 'lucide-react'
import { isNetworkError } from '../../../api/networkError'
import EmptyResult from '../../../components/EmptyResult'
import { Icon } from '../../../components/Icon'
import { useT } from '../../../i18n/runtime'

export function QueryFailure({
  error,
  onRetry,
}: {
  error: Error
  onRetry: () => void
}) {
  const tr = useT()
  const offline = isNetworkError(error)
  return (
    <EmptyResult
      role="alert"
      icon={<Icon icon={offline ? WifiOff : CircleAlert} />}
      title={tr('common.error.couldnTLoad')}
      description={tr('showcase.preview.loadFailureDescription')}
      action={{
        label: tr('common.actions.tryAgain'),
        onPress: onRetry,
        variant: 'emphasis',
      }}
    />
  )
}
