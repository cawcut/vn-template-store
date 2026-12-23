import { z } from 'zod';

const RELEASE_URL = 'https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/release.json';
const CHECK_INTERVAL = 10 * 60 * 1000;
const RETRY_INTERVAL = 60 * 1000;
const MAX_MANIFEST_BYTES = 64 * 1024;
const versionPattern = /^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8}))?$/;

const releaseManifest = z.object({
  version: z.string().regex(versionPattern),
  minimum_version: z.string().regex(versionPattern),
  image_digest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  release_notes: z.string().trim().min(1).max(32_000),
});

const deploymentType = z.enum(['aws_cloudformation', 'docker_compose', 'docker', 'unknown']);

export const softwareUpdate = z.strictObject({
  current_version: z.string(),
  status: z.enum(['unavailable', 'up_to_date', 'available']),
  deployment_type: deploymentType.describe('Installation method, independent of release availability'),
  update_action: z.enum(['in_app', 'aws_console', 'manual', 'unavailable'])
    .describe('Available action for the offered release'),
  release: z.strictObject({
    version: z.string(),
    notes: z.string(),
    minimum_version: z.string(),
  }).nullable(),
  upgrade_url: z.url().nullable(),
  in_app_upgrade: z.boolean(),
});

export type SoftwareUpdate = z.infer<typeof softwareUpdate>;

function compareVersions(left: string, right: string): number {
  const current = left.split('.').map(Number);
  const target = right.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (current[index] ?? 0) - (target[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

export function awsUpgradeConsole(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.origin !== 'https://console.aws.amazon.com' || url.username || url.password || url.hash) return null;
    if (!/^\/systems-manager\/automation\/execute\/VNTemplateStoreUpgrade-[a-f0-9-]+$/.test(url.pathname)) return null;
    if (!/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(url.searchParams.get('region') ?? '')) return null;
    return url;
  } catch {
    return null;
  }
}

export function getDeploymentType(env: Record<string, string | undefined>) {
  // A valid stack-specific upgrade URL also identifies older CloudFormation installs.
  if (awsUpgradeConsole(env.AWS_UPGRADE_URL)) return 'aws_cloudformation';
  return deploymentType.safeParse(env.DEPLOYMENT_TYPE).data ?? 'unknown';
}

export function createUpdateChecker(currentVersion: string, env: Record<string, string | undefined>) {
  const manifestUrl = env.NODE_ENV === 'production' ? RELEASE_URL : (env.RELEASE_MANIFEST_URL ?? RELEASE_URL);
  const configuredAwsUpgrade = awsUpgradeConsole(env.AWS_UPGRADE_URL);
  const deployment = getDeploymentType(env);
  const base = {
    current_version: currentVersion,
    deployment_type: deployment,
    update_action: 'unavailable' as const,
    release: null,
    upgrade_url: null,
    in_app_upgrade: false,
  };
  let expiresAt = 0;
  let pending: Promise<SoftwareUpdate> | undefined;

  async function check(): Promise<SoftwareUpdate> {
    if (!versionPattern.test(currentVersion)) return { ...base, status: 'unavailable' };
    const response = await fetch(manifestUrl, { redirect: 'error', signal: AbortSignal.timeout(4000) });
    if (!response.ok || Number(response.headers.get('content-length')) > MAX_MANIFEST_BYTES || !response.body) {
      throw new Error('Release manifest is unavailable');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_MANIFEST_BYTES) throw new Error('Release manifest is too large');
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally {
      await reader.cancel().catch(() => {});
    }
    const release = releaseManifest.parse(JSON.parse(text));
    if (compareVersions(release.minimum_version, release.version) > 0) throw new Error('Invalid release version range');
    if (compareVersions(release.version, currentVersion) <= 0) return { ...base, status: 'up_to_date' };
    const supported = compareVersions(currentVersion, release.minimum_version) >= 0;
    const upgrade = supported && configuredAwsUpgrade ? new URL(configuredAwsUpgrade) : null;
    const inAppUpgrade = upgrade !== null && env.AWS_IN_APP_UPGRADE === 'true';
    let updateAction: SoftwareUpdate['update_action'] = 'unavailable';
    if (upgrade) {
      upgrade.hash = `documentVersion=$LATEST&TargetVersion=${release.version}`;
      updateAction = inAppUpgrade ? 'in_app' : 'aws_console';
    } else if (supported && deployment !== 'aws_cloudformation') {
      updateAction = 'manual';
    }

    return {
      ...base,
      update_action: updateAction,
      status: 'available',
      release: { version: release.version, notes: release.release_notes, minimum_version: release.minimum_version },
      upgrade_url: upgrade?.href ?? null,
      in_app_upgrade: inAppUpgrade,
    };
  }

  return () => {
    if (pending && Date.now() < expiresAt) return pending;
    expiresAt = Date.now() + CHECK_INTERVAL;
    pending = check().catch(() => {
      expiresAt = Date.now() + RETRY_INTERVAL;
      return { ...base, status: 'unavailable' };
    });
    return pending;
  };
}
