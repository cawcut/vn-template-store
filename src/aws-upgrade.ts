import { GetAutomationExecutionCommand, SSMClient, StartAutomationExecutionCommand } from '@aws-sdk/client-ssm';
import { z } from 'zod';

import { awsUpgradeConsole } from './release-updates.js';

export const upgradeExecution = z.strictObject({
  execution_id: z.uuid(),
  target_version: z.string(),
  status: z.enum(['queued', 'running', 'succeeded', 'failed']),
  phase: z.literal('stack').optional(),
});
export const upgradeRequest = z.strictObject({ target_version: z.string().max(29), request_id: z.uuid() });
export const upgradeExecutionId = z.strictObject({ id: z.uuid() });

export type UpgradeExecution = z.infer<typeof upgradeExecution>;
export interface AwsUpgrade {
  start(version: string, requestId: string): Promise<UpgradeExecution>;
  status(id: string): Promise<UpgradeExecution | null>;
}

const successful = new Set(['Success', 'CompletedWithSuccess']);
const unsuccessful = new Set(['Failed', 'TimedOut', 'Cancelled', 'Rejected', 'CompletedWithFailure', 'Exited', 'ChangeCalendarOverrideRejected']);
const queued = new Set(['Pending', 'Scheduled', 'PendingApproval', 'Approved', 'ChangeCalendarOverrideApproved', 'PendingChangeCalendarOverride']);

export function createAwsUpgrade(env: Record<string, string | undefined>): AwsUpgrade | null {
  const url = awsUpgradeConsole(env.AWS_UPGRADE_URL);
  if (env.AWS_IN_APP_UPGRADE !== 'true' || !url) return null;

  const documentName = url.pathname.split('/').at(-1)!;
  const ssm = new SSMClient({ region: url.searchParams.get('region')! });
  const options = () => ({ abortSignal: AbortSignal.timeout(12_000) });

  return {
    async start(version, requestId) {
      const result = await ssm.send(new StartAutomationExecutionCommand({
        DocumentName: documentName,
        DocumentVersion: '$LATEST',
        ClientToken: requestId,
        Parameters: { TargetVersion: [version] },
        ...(env.AWS_STACK_UPGRADE === 'true' ? {} : { Tags: [{ Key: 'StoreUpgrade', Value: documentName }] }),
      }), options());
      const id = z.uuid().parse(result.AutomationExecutionId);
      return { execution_id: id, target_version: version, status: 'queued' };
    },
    async status(id) {
      try {
        const { AutomationExecution: execution } = await ssm.send(new GetAutomationExecutionCommand({ AutomationExecutionId: id }), options());
        const version = execution?.Parameters?.TargetVersion?.[0];
        const status = execution?.AutomationExecutionStatus;
        if (execution?.DocumentName !== documentName || !version || !status) return null;
        return {
          execution_id: id,
          target_version: version,
          status: successful.has(status) ? 'succeeded' : unsuccessful.has(status) ? 'failed' : queued.has(status) ? 'queued' : 'running',
          ...(execution.CurrentStepName === 'applyStackChanges' ? { phase: 'stack' as const } : {}),
        };
      } catch (error) {
        if (error instanceof Error && ['AutomationExecutionNotFoundException', 'AccessDeniedException', 'AccessDenied'].includes(error.name)) return null;
        throw error;
      }
    },
  };
}
