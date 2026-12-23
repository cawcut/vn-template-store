import { useQueryClient } from '@tanstack/react-query'
import { useApiTokensQuery } from '../../query/settingsQueries'
import { useAdminMutation } from '../../query/useAdminMutation'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import { queryKeys } from '../../query/queryKeys'
import { QueryFailure } from '../../query/QueryFailure'
import { SharedOverflowText } from '../../../../components/SharedOverflowText'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'

import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { useState, type FormEvent } from 'react'
import {
  Link,
  Table,
  TableHeader,
  TableBody,
  Column,
  Row,
  Cell,
} from 'react-aria-components'
import { Button as AdminButton } from '../../../../components/Button'
import { ButtonInline } from '../../../../components/ButtonInline'
import { Confirm } from '../../../../components/Confirm'
import { CopyUrl } from './CopyUrl'
import { TokenCodeBlock } from './TokenCodeBlock'
import {
  adminApi,
  json,
  type ApiToken,
  type ApiTokenList,
  type CreatedApiToken,
} from '../../api/client'
import { AdminModal } from '../../components/AdminModal'
import {
  SettingsField,
  SettingsRow,
  SettingsSection,
} from '../../components/SettingsForm'
import './api-access.css'

const tokenDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const NAME_MAX_LENGTH = 64
const TOKEN_LIMIT = 20

// Admin API tokens: what scripts and AI assistants use instead of signing in.
export function ApiAccessSection() {
  const tr = useT()

  const query = useApiTokensQuery()
  const list = query.data
  const client = useQueryClient(),
    scope = useAdminQueryScope()
  const revokeToken = useAdminMutation<void, number>({
    key: queryKeys.apiTokens.revoke(scope),
    resources: [queryKeys.apiTokens.list(scope)],
    path: '/api-tokens',
    action: (id) =>
      adminApi<void>(
        `/api-tokens/${id}`,
        { method: 'DELETE' },
        { queryManaged: true }
      ),
    update: (_, id) => {
      client.setQueryData<ApiTokenList>(
        queryKeys.apiTokens.list(scope),
        (previous) =>
          previous && {
            ...previous,
            items: previous.items.filter((token) => token.id !== id),
          }
      )
    },
  })
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<number | null>(null)
  async function revoke(token: ApiToken) {
    if (
      !(await Confirm({
        title: tr('admin.settings.revokeToken'),
        body: tr(
          'admin.apiAccessSection.revokeNameAppsAndAssistantsUsingThisTokenWillStopWorking',
          { name: token.name }
        ),
        confirmText: tr('admin.settings.revoke'),
      }))
    )
      return
    setRevoking(token.id)
    try {
      await revokeToken.mutateAsync(token.id)
    } catch {
      // adminApi already showed the error.
    } finally {
      setRevoking(null)
    }
  }

  const full = !!list && list.items.length >= TOKEN_LIMIT
  if (!list && query.error)
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  return (
    <SettingsSection title={tr('admin.settings.aPIAccess')} hideHeading>
      <ErrorToast error={error} />
      {list && (
        <>
          {list.usage.mcp_url && (
            <>
              <div className="api-access-section-heading">
                <h2>{tr('admin.settings.mCP')}</h2>
              </div>
              <SettingsRow
                label={tr('admin.settings.mCPServerURL')}
                interactiveDescription
                description={
                  <div className="api-access-mcp-help">
                    <strong>{tr('admin.settings.mcpServerHelpTitle')}</strong>
                    <p>{tr('admin.settings.mcpServerHelp')}</p>
                    <Link
                      href="https://code.claude.com/docs/en/mcp#option-1-add-a-remote-http-server"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {tr('admin.settings.viewMcpSetupGuide')}
                    </Link>
                  </div>
                }
              >
                <CopyUrl
                  value={list.usage.mcp_url}
                  label={tr('admin.settings.mCPServerURL')}
                />
              </SettingsRow>
              <hr className="api-access-divider" />
            </>
          )}
          <div className="api-access-section-heading">
            <h2>{tr('admin.settings.rESTAPI')}</h2>
            <p className="admin-settings-description">
              {tr('admin.settings.restApiDescription')}
            </p>
          </div>
          <SettingsRow
            label={tr('admin.settings.aPIBaseURL')}
            description={tr(
              'admin.settings.sendTheTokenAsAuthorizationBearerToken'
            )}
          >
            <CopyUrl
              value={list.usage.api_base_url}
              label={tr('admin.settings.aPIBaseURL')}
            />
          </SettingsRow>
          {list.usage.openapi_url && (
            <SettingsRow label={tr('admin.settings.openAPIDocument')}>
              <Link
                className="api-access-link"
                href={list.usage.openapi_url}
                target="_blank"
                rel="noreferrer"
              >
                {tr('admin.settings.viewOpenApiDocument')}
              </Link>
            </SettingsRow>
          )}
        </>
      )}
      <hr className="api-access-divider" />
      <SettingsRow label={tr('admin.settings.aPITokens')}>
        {!list && !error && <LoadingSkeleton rows={3} />}
        {list && list.items.length > 0 && (
          <div className="api-access-table-wrap">
            <Table
              className="admin-table api-access-table"
              aria-label={tr('admin.settings.aPITokens')}
            >
              <TableHeader>
                <Column isRowHeader>{tr('common.fields.name')}</Column>
                <Column>{tr('admin.settings.tokenLastUsed')}</Column>
                <Column aria-label={tr('common.feedback.actions')} />
              </TableHeader>
              <TableBody items={list.items} dependencies={[revoking]}>
                {(token) => (
                  <Row id={token.id}>
                    <Cell>
                      <span className="api-access-token-name">
                        <span
                          className="api-access-token-dot"
                          aria-hidden="true"
                        />
                        <SharedOverflowText text={token.name} />
                      </span>
                    </Cell>
                    <Cell>
                      <span
                        className={
                          token.last_used_at
                            ? undefined
                            : 'api-access-never-used'
                        }
                      >
                        {token.last_used_at
                          ? tokenDate.format(new Date(token.last_used_at))
                          : tr('admin.settings.neverUsed')}
                      </span>
                    </Cell>
                    <Cell>
                      <ButtonInline
                        isPending={revoking === token.id}
                        isDisabled={revoking !== null}
                        aria-label={tr('admin.apiAccessSection.revokeName', {
                          name: token.name,
                        })}
                        onPress={() => void revoke(token)}
                      >
                        {tr('admin.settings.revoke')}
                      </ButtonInline>
                    </Cell>
                  </Row>
                )}
              </TableBody>
            </Table>
          </div>
        )}
        <ButtonInline
          isDisabled={!list || full}
          onPress={() => setCreating(true)}
        >
          {tr('admin.settings.createNew')}
        </ButtonInline>
        {full && (
          <span className="admin-settings-description">
            {tr(
              'admin.apiAccessSection.youCanHaveUpToTokensRevokeOneToCreateAnother',
              { tOKENLIMIT: TOKEN_LIMIT }
            )}
          </span>
        )}
      </SettingsRow>
      {creating && list && (
        <CreateTokenDialog
          usage={list.usage}
          onClose={() => setCreating(false)}
        />
      )}
    </SettingsSection>
  )
}

function CreateTokenDialog({
  usage,
  onClose,
}: {
  usage: ApiTokenList['usage']
  onClose: () => void
}) {
  const tr = useT()

  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<CreatedApiToken | null>(null)
  const client = useQueryClient(),
    scope = useAdminQueryScope()
  const createToken = useAdminMutation<ApiToken, string>({
    key: queryKeys.apiTokens.create(scope),
    resources: [queryKeys.apiTokens.list(scope)],
    path: '/api-tokens',
    action: async (name) => {
      const result = await adminApi<CreatedApiToken>(
        '/api-tokens',
        json('POST', { name }),
        { queryManaged: true }
      )
      setCreated(result)
      const { token: secret, ...metadata } = result
      return metadata
    },
    update: (token) => {
      client.setQueryData<ApiTokenList>(
        queryKeys.apiTokens.list(scope),
        (previous) =>
          previous && { ...previous, items: [...previous.items, token] }
      )
    },
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (created) return onClose()
    if (busy || !name.trim()) return
    setBusy(true)
    setError('')
    try {
      await createToken.mutateAsync(name.trim())
    } catch (cause) {
      setError(inlineErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (created) {
    const curl = `curl -H "Authorization: Bearer ${created.token}" ${usage.api_base_url}/templates`
    const claudeCode = usage.mcp_url
      ? `claude mcp add --transport http vn-store ${usage.mcp_url} --header "Authorization: Bearer ${created.token}"`
      : ''
    const cursor = usage.mcp_url
      ? JSON.stringify(
          {
            mcpServers: {
              'vn-store': {
                url: usage.mcp_url,
                headers: { Authorization: `Bearer ${created.token}` },
              },
            },
          },
          null,
          2
        )
      : ''
    return (
      <AdminModal
        title={tr('admin.settings.tokenCreated')}
        size="medium"
        onClose={onClose}
        onSubmit={submit}
        footer={
          <AdminButton type="submit" isPending={busy}>
            {tr('common.actions.done')}
          </AdminButton>
        }
      >
        <div className="api-access-created">
          <p className="api-access-warning" role="status">
            {tr('admin.settings.copyThisTokenNowYouWonTBeAbleToSee')}
          </p>
          <TokenCodeBlock
            value={created.token}
            label={tr('admin.settings.copyToken')}
          />
          <h3>{tr('admin.settings.rESTAPI')}</h3>
          <p className="admin-settings-description">
            {tr('admin.settings.sendTheTokenInTheAuthorizationHeader')}
          </p>
          <TokenCodeBlock
            value={curl}
            label={tr('admin.settings.copyCommand')}
          />
          {claudeCode && (
            <>
              <h3>{tr('admin.settings.mCP')}</h3>
              <p className="admin-settings-description">
                {tr('admin.settings.addTheStoreToClaudeCode')}
              </p>
              <TokenCodeBlock
                value={claudeCode}
                label={tr('admin.settings.copyCommand')}
              />
              <p className="admin-settings-description">
                {tr('admin.settings.orAddItToCursorSCursorMcpJson')}
              </p>
              <TokenCodeBlock
                value={cursor}
                label={tr('admin.settings.copyConfiguration')}
              />
            </>
          )}
        </div>
      </AdminModal>
    )
  }

  return (
    <AdminModal
      title={tr('admin.settings.createToken')}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <AdminButton tone="neutral" isDisabled={busy} onPress={onClose}>
            {tr('common.actions.cancel')}
          </AdminButton>
          <AdminButton
            type="submit"
            isDisabled={busy || !name.trim()}
            isPending={busy}
          >
            {tr('admin.settings.createTokenVariant239932917')}
          </AdminButton>
        </>
      }
    >
      <ErrorToast error={error} />
      <div className="api-access-token-form">
        <SettingsField
          label={tr('admin.settings.tokenName')}
          value={name}
          onChange={setName}
          isRequired
          isDisabled={busy}
          maxLength={NAME_MAX_LENGTH}
          autoFocus
          placeholder={tr('admin.settings.eGClaudeCodeLaptop')}
          validate={(value) =>
            !value.trim() ? tr('admin.settings.tokenNameIsRequired') : null
          }
        />
      </div>
    </AdminModal>
  )
}
