import semver from 'semver';

import type { ArtifactFrontMatter, ChangelogEntry } from '../schemas/artifact.js';
import type { BumpKind } from '../schemas/common.js';

export const INITIAL_VERSION = '1.0.0';

/** Next version for a bump (PROJECT_BRIEF.md §13.1: MAJOR scope/breaking, MINOR additive, PATCH clarification). */
export function bumpVersion(version: string, kind: BumpKind): string {
  const next = semver.inc(version, kind);
  if (next === null) throw new Error(`Cannot bump invalid version "${version}"`);
  return next;
}

/** Classifies the change between two versions; null when `to` is not newer. */
export function classifyChange(from: string, to: string): BumpKind | null {
  if (!semver.gt(to, from)) return null;
  const diff = semver.diff(from, to);
  if (diff === 'major' || diff === 'premajor') return 'major';
  if (diff === 'minor' || diff === 'preminor') return 'minor';
  return 'patch';
}

export interface BumpRequest {
  kind: BumpKind;
  summary: string;
  cr?: string | null;
  date: string;
}

/**
 * Applies a version bump to front matter.
 * Rule (§13.2): an approved artifact can only change through a change request.
 */
export function applyBump(meta: ArtifactFrontMatter, request: BumpRequest): ArtifactFrontMatter {
  const cr = request.cr ?? null;
  if (meta.status === 'approved' && cr === null) {
    throw new Error(
      `${meta.artifact} ${meta.version} is approved; changing it needs a change request (cr)`,
    );
  }
  if (meta.status === 'superseded') {
    throw new Error(`${meta.artifact} ${meta.version} is superseded and cannot change`);
  }
  const version = bumpVersion(meta.version, request.kind);
  const entry: ChangelogEntry = { version, date: request.date, summary: request.summary, cr };
  return {
    ...meta,
    version,
    status: 'draft',
    updated: request.date,
    changelog: [...meta.changelog, entry],
  };
}

/** True when every changelog version is strictly newer than the one before. */
export function isChangelogMonotonic(changelog: readonly ChangelogEntry[]): boolean {
  return changelog.every((entry, i) => {
    const previous = changelog[i - 1];
    return previous === undefined || semver.gt(entry.version, previous.version);
  });
}
