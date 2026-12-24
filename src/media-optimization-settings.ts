import type Database from 'better-sqlite3';
import { z } from 'zod';

import { coverSizes, previewSizes, previewQualities } from './media-optimization-options.js';
export const mediaOptimizationSettings = z.strictObject({
  cover_max_edge: z.literal(coverSizes),
  preview_max_edge: z.literal(previewSizes),
  preview_quality: z.enum(previewQualities),
});
export type MediaOptimizationSettings = z.infer<typeof mediaOptimizationSettings>;

export function getMediaOptimization(db: Database.Database) {
  return mediaOptimizationSettings.parse(db.prepare(
    'SELECT cover_max_edge, preview_max_edge, preview_quality FROM media_optimization_setting WHERE id=1',
  ).get());
}

export function setMediaOptimization(db: Database.Database, settings: MediaOptimizationSettings) {
  db.prepare(`UPDATE media_optimization_setting SET cover_max_edge=@cover_max_edge,
    preview_max_edge=@preview_max_edge, preview_quality=@preview_quality WHERE id=1`).run(settings);
  return settings;
}
