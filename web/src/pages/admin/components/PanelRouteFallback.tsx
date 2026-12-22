import { useT } from '../../../i18n/runtime'
import { AdminModal } from './AdminModal'
import EmptyResult from '../../../components/EmptyResult'

export function PanelRouteFallback({
  title,
  error,
  onClose,
}: {
  title: string
  error?: string
  onClose: () => void
}) {
  const tr = useT()
  return (
    <AdminModal
      title={title}
      size="side"
      isLoading={!error}
      onClose={onClose}
      onSubmit={(event) => event.preventDefault()}
      footer={null}
    >
      {error && (
        <EmptyResult
          title={tr('common.error.couldNotLoadPage')}
          description={error}
        />
      )}
    </AdminModal>
  )
}
