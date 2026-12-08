import { describe, expect, it, vi } from 'vitest'
import { GITHUB_RELEASES_LATEST_URL } from '../../shared/appLinks'
import { checkForUpdate } from '../../electron/main/updates/checkForUpdate'

describe('checkForUpdate', () => {
  it('reports an update when latest tag is newer', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        tag_name: 'v1.3.0',
        html_url: 'https://github.com/Tyomich4736/Open-Tick/releases/tag/v1.3.0',
        draft: false,
        prerelease: false,
      }),
    ) as unknown as typeof fetch

    await expect(checkForUpdate('1.2.3', fetchImpl)).resolves.toEqual({
      available: true,
      latestVersion: '1.3.0',
      releaseUrl: 'https://github.com/Tyomich4736/Open-Tick/releases/tag/v1.3.0',
    })
  })

  it('returns unavailable for same or older tags', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ tag_name: 'v1.2.3', html_url: GITHUB_RELEASES_LATEST_URL }),
    ) as unknown as typeof fetch

    await expect(checkForUpdate('1.2.3', fetchImpl)).resolves.toEqual({ available: false })
  })

  it('falls back to releases/latest when html_url is missing', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ tag_name: 'v9.0.0' }),
    ) as unknown as typeof fetch

    await expect(checkForUpdate('1.0.0', fetchImpl)).resolves.toEqual({
      available: true,
      latestVersion: '9.0.0',
      releaseUrl: GITHUB_RELEASES_LATEST_URL,
    })
  })

  it('stays quiet on network or HTTP failures', async () => {
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    await expect(checkForUpdate('1.0.0', failing)).resolves.toEqual({ available: false })

    const notFound = vi.fn(async () => new Response('nope', { status: 404 })) as unknown as typeof fetch
    await expect(checkForUpdate('1.0.0', notFound)).resolves.toEqual({ available: false })
  })
})
