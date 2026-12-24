import baseline from "./0001-baseline.js";
import categories from "./0002-categories.js";
import collections from "./0003-collections.js";
import banners from "./0004-banners.js";
import apiTokens from "./0005-api-tokens.js";
import storageUploadId from "./0006-storage-upload-id.js";
import templateFiles from "./0007-template-files.js";
import showcase from "./0008-showcase.js";
import showcaseRemoval from "./0009-showcase-removal.js";
import showcaseCache from "./0010-showcase-cache.js";
import showcaseCacheUpgrade from "./0011-showcase-cache-upgrade.js";
import showcaseCacheTrigger from "./0012-showcase-cache-trigger.js";
import fileGc from "./0013-file-gc.js";
import showcaseAutoPublish from "./0014-showcase-auto-publish.js";
import siteLanguage from "./0014-site-language.js";
import fileGcAttempt from "./0015-file-gc-attempt.js";
import collectionLongDescription from "./0016-collection-long-description.js";
import mediaOptimization from "./0017-media-optimization.js";
import workflowTemplates from "./0018-workflow-templates.js";
import type { Migration } from "./types.js";

// In order. Explicit imports rather than a directory scan, so tsc output and
// tsx behave the same. Never edit or reorder a migration that has shipped;
// add a new one.
export const migrations: Migration[] = [
  baseline,
  categories,
  collections,
  banners,
  apiTokens,
  storageUploadId,
  templateFiles,
  showcase,
  showcaseRemoval,
  showcaseCache,
  showcaseCacheUpgrade,
  showcaseCacheTrigger,
  fileGc,
  siteLanguage,
  showcaseAutoPublish,
  fileGcAttempt,
  collectionLongDescription,
  mediaOptimization,
  workflowTemplates,
];
