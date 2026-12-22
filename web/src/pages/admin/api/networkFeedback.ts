import { translate as tr } from '../../../i18n/runtime'
import { showErrorToast } from '../../../components/Toast/queue'
let reported = false
export function reportAdminNetworkError() {
  if (!reported) {
    reported = true
    showErrorToast(tr('common.error.networkError'))
  }
}
export function resetAdminNetworkError() {
  reported = false
}
