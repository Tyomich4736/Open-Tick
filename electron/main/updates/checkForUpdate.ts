import {
  GITHUB_API_LATEST_RELEASE,
  GITHUB_RELEASES_LATEST_URL,
} from '@shared/appLinks'
import { isNewerVersion } from '@shared/semver'

export type UpdateCheckResult =
  | { available: false }
  | { available: true; latestVersion: string; releaseUrl: string }

interface GithubReleaseJson {
  tag_name?: string
  html_url?: string
  draft?: boolean
  prerelease?: boolean
}

/**
 * Compare `currentVersion` to GitHub's latest non-prerelease release.
 * Network / parse failures → no update (callers should stay silent).
 */
export async function checkForUpdate(
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  try {
    const response = await fetchImpl(GITHUB_API_LATEST_RELEASE, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Open-Tick',
      },
    })
    if (!response.ok) return { available: false }

    const body = (await response.json()) as GithubReleaseJson
    if (body.draft || body.prerelease) return { available: false }

    const tag = body.tag_name?.trim()
    if (!tag || !isNewerVersion(currentVersion, tag)) return { available: false }

    return {
      available: true,
      latestVersion: tag.replace(/^v/i, ''),
      releaseUrl: body.html_url?.trim() || GITHUB_RELEASES_LATEST_URL,
    }
  } catch {
    return { available: false }
  }
}
