import { translate as tr, useT } from '../../i18n/runtime'
import { CircleAlert, CircleCheck, CircleX, X } from 'lucide-react'
import { Icon } from '../Icon'
import {
  Button,
  Text,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastRegion as ToastRegion,
} from 'react-aria-components'
import { toastQueue } from './queue'
import './styles.css'

export function ToastViewport() {
  const tr = useT()

  return (
    <ToastRegion
      queue={toastQueue}
      className="admin-toast-region"
      aria-label={tr('common.notifications.notifications')}
      data-app-theme="admin"
    >
      {({ toast }) => (
        <Toast
          toast={toast}
          className={`admin-toast admin-toast-${toast.content.variant}`}
        >
          <span className="admin-toast-icon" aria-hidden="true">
            <Icon
              icon={
                toast.content.variant === 'error'
                  ? CircleX
                  : toast.content.variant === 'success'
                    ? CircleCheck
                    : CircleAlert
              }
              color="currentColor"
            />
          </span>
          <ToastContent className="admin-toast-content">
            {toast.content.title && (
              <Text slot="title" className="admin-toast-title">
                {toast.content.title}
              </Text>
            )}
            <Text slot="description" className="admin-toast-message">
              {toast.content.message}
            </Text>
          </ToastContent>
          <Button
            slot="close"
            className="admin-toast-close"
            aria-label={tr('common.notifications.dismissNotification')}
          >
            <Icon icon={X} />
          </Button>
        </Toast>
      )}
    </ToastRegion>
  )
}
