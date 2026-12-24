import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import type Database from 'better-sqlite3';
import { z } from 'zod';

import { coverSizes, previewSizes, previewQualities } from './media-optimization-options.js';
import { awsUpgradeConsole } from './release-updates.js';

const schema = z.strictObject({
  cover_max_edge: z.literal(coverSizes),
  preview_max_edge: z.literal(previewSizes),
  preview_quality: z.enum(previewQualities),
});
export type MediaOptimizationSettings = z.infer<typeof schema>;

export const defaultMediaOptimization: MediaOptimizationSettings = {
  cover_max_edge: 720,
  preview_max_edge: 960,
  preview_quality: 'balanced',
};

export function setMediaOptimization(db: Database.Database, settings: MediaOptimizationSettings) {
  db.prepare(`UPDATE media_optimization_setting SET cover_max_edge=@cover_max_edge,
    preview_max_edge=@preview_max_edge, preview_quality=@preview_quality WHERE id=1 AND
    (cover_max_edge<>@cover_max_edge OR preview_max_edge<>@preview_max_edge OR preview_quality<>@preview_quality)`).run(settings);
}

export function awsMediaOptimizationParameter(upgradeUrl: string | undefined) {
  const url = awsUpgradeConsole(upgradeUrl);
  const stackSuffix = url?.pathname.split('/VNTemplateStoreUpgrade-').at(1);
  if (!url || !stackSuffix) return null;
  return { region: url.searchParams.get('region')!, name: `/vn-template-store/${stackSuffix}/media-optimization` };
}

export function parseAwsMediaOptimization(value: string | undefined): MediaOptimizationSettings {
  return value === undefined ? defaultMediaOptimization : schema.parse(JSON.parse(value));
}

export async function startMediaOptimizationConfiguration(
  db: Database.Database, upgradeUrl: string | undefined, report: (error: unknown) => void,
) {
  setMediaOptimization(db, defaultMediaOptimization);
  const parameter = awsMediaOptimizationParameter(upgradeUrl);
  if (!parameter) return async () => {};

  const ssm = new SSMClient({ region: parameter.region });
  let active: Promise<void> | undefined;
  const refresh = async () => {
    let settings: MediaOptimizationSettings;
    try {
      const result = await ssm.send(new GetParameterCommand({ Name: parameter.name }), {
        abortSignal: AbortSignal.timeout(4000),
      });
      settings = parseAwsMediaOptimization(result.Parameter?.Value);
    } catch (err) {
      if (!(err instanceof Error && err.name === 'ParameterNotFound')) {
        report(err);
        return;
      }
      settings = defaultMediaOptimization;
    }
    setMediaOptimization(db, settings);
  };
  await refresh();
  const timer = setInterval(() => {
    if (active) return;
    active = refresh().catch(report).finally(() => { active = undefined; });
  }, 60_000);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await active;
    ssm.destroy();
  };
}
