import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from './apiClient'
import { authService } from './authService'
import { profileService } from './profileService'
import { taxRuleService } from './taxRuleService'

describe('Gateway API client', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => 'fixture-session' })
    vi.stubGlobal('sessionStorage', { getItem: () => null })
  })

  afterEach(() => vi.unstubAllGlobals())

  it.each(['/api/v1/admin/platform-policy', '/api/v1/admin/tax-rules'])('keeps %s on the same origin', async (url) => {
    const adapter = vi.fn(async (config) => ({ data: { url: config.url } }))
    await expect(apiClient.get(url, { adapter })).resolves.toEqual({ url })
    const [config] = adapter.mock.calls[0]
    expect(config.baseURL).toBeUndefined()
    expect(config.headers.get('Authorization')).toBe('Bearer fixture-session')
  })

  it.each([
    ['https://backend.example/api/v1/admin/platform-policy', {}],
    ['//backend.example/api/v1/admin/platform-policy', {}],
    ['/api/v1/admin/platform-policy', { baseURL: 'https://backend.example' }],
  ])('rejects requests that could bypass the proxy (%s)', async (url, config) => {
    const adapter = vi.fn()
    await expect(apiClient.get(url, { ...config, adapter })).rejects.toThrow()
    expect(adapter).not.toHaveBeenCalled()
  })

  it.each([
    ['profile service', profileService],
    ['auth service', authService],
  ])('reads and updates the profile through the versioned Gateway alias in the %s', async (_name, service) => {
    const profile = { fullName: 'Kiểm thử' }
    const adapter = vi.fn(async () => ({ data: { success: true, data: profile } }))
    const defaultAdapter = apiClient.defaults.adapter
    apiClient.defaults.adapter = adapter
    try {
      await expect(service.getProfile()).resolves.toEqual(profile)
      await expect(service.updateProfile(profile)).resolves.toEqual(profile)
      const [[read], [update]] = adapter.mock.calls
      expect(read).toMatchObject({ method: 'get', url: '/api/v1/profile' })
      expect(update).toMatchObject({ method: 'put', url: '/api/v1/profile' })
      expect(JSON.parse(update.data)).toMatchObject(profile)
    } finally {
      apiClient.defaults.adapter = defaultAdapter
    }
  })

  it.each([
    ['list', () => taxRuleService.getAllRuleSets(), 'get', '/api/v1/admin/tax-rules'],
    ['year lookup', () => taxRuleService.getRuleSetByYear(2026), 'get', '/api/v1/admin/tax-rules/year/2026'],
    ['detail', () => taxRuleService.getRuleSetDetail('rule-set-1'), 'get', '/api/v1/admin/tax-rules/rule-set-1'],
    ['update', () => taxRuleService.updateRuleSet('rule-set-1', { name: 'Test' }), 'put', '/api/v1/admin/tax-rules/rule-set-1'],
    ['approval', () => taxRuleService.approveRuleSet('rule-set-1'), 'post', '/api/v1/admin/tax-rules/rule-set-1/approve'],
  ])('sends the tax rule %s request through the management endpoint', async (_operation, request, method, url) => {
    const response = { message: 'OK' }
    const adapter = vi.fn(async () => ({ data: response }))
    const defaultAdapter = apiClient.defaults.adapter
    apiClient.defaults.adapter = adapter
    try {
      await expect(request()).resolves.toEqual(response)
      expect(adapter).toHaveBeenCalledTimes(1)
      const [config] = adapter.mock.calls[0]
      expect(config).toMatchObject({ method, url })
      expect(config.headers.get('Authorization')).toBe('Bearer fixture-session')
      if (method === 'put') expect(JSON.parse(config.data)).toEqual({ name: 'Test' })
    } finally {
      apiClient.defaults.adapter = defaultAdapter
    }
  })
})
