import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

import { apiClient } from './apiClient'
import { adminAiKeyService } from './adminAiKeyService'

describe('adminAiKeyService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches keys via the Gateway admin endpoint and omits masked_api_key', async () => {
    apiClient.get.mockResolvedValueOnce([
      {
        id: 'key-1',
        provider: 'GEMINI',
        key_name: 'Primary Key',
        masked_api_key: 'AIzaSy...1234',
        priority: 1,
        is_active: true,
        status: 'ACTIVE',
        request_count: 15,
        last_used_at: '2026-12-07T08:00:00Z',
        cooldown_until: null,
        created_at: '2026-12-01T00:00:00Z',
      },
    ])

    const result = await adminAiKeyService.getAllKeys()
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/admin/ai-keys')
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({
      id: 'key-1',
      provider: 'GEMINI',
      key_name: 'Primary Key',
      priority: 1,
      is_active: true,
      status: 'ACTIVE',
      request_count: 15,
      last_used_at: '2026-12-07T08:00:00Z',
      cooldown_until: null,
      created_at: '2026-12-01T00:00:00Z',
    })
    expect(result[0]).not.toHaveProperty('masked_api_key')
  })

  it('preserves a permission failure from the Gateway admin endpoint', async () => {
    apiClient.get.mockRejectedValueOnce({ status: 403, message: 'Không có quyền.' })
    await expect(adminAiKeyService.getAllKeys()).rejects.toMatchObject({ status: 403 })
    expect(apiClient.get).toHaveBeenCalledTimes(1)
  })

  it('syncs is_active=false via PUT after creating a new key when unchecked', async () => {
    apiClient.post.mockResolvedValueOnce({
        id: 'key-new',
        provider: 'GEMINI',
        key_name: 'Paused Key',
        priority: 3,
        is_active: true,
        status: 'ACTIVE',
        request_count: 0,
    })
    apiClient.put.mockResolvedValueOnce({
        id: 'key-new',
        provider: 'GEMINI',
        key_name: 'Paused Key',
        priority: 3,
        is_active: false,
        status: 'ACTIVE',
        request_count: 0,
    })

    const created = await adminAiKeyService.createKey({
      key_name: 'Paused Key',
      api_key: 'AIzaSyTestKey123456789',
      provider: 'GEMINI',
      priority: 3,
      is_active: false,
    })

    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/admin/ai-keys', {
      key_name: 'Paused Key',
      api_key: 'AIzaSyTestKey123456789',
      provider: 'GEMINI',
      priority: 3,
    })
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/admin/ai-keys/key-new', { is_active: false })
    expect(created.is_active).toBe(false)
  })

  it('extracts FastAPI detail error message cleanly without falling back on 400', async () => {
    apiClient.post.mockRejectedValueOnce({
      status: 400,
      response: {
        status: 400,
        data: { detail: 'API Key không hợp lệ hoặc đã bị khóa bởi Google.' },
      },
      data: { detail: 'API Key không hợp lệ hoặc đã bị khóa bởi Google.' },
    })

    await expect(
      adminAiKeyService.createKey({
        key_name: 'Bad Key',
        api_key: 'invalid-key-12345',
      })
    ).rejects.toThrow('API Key không hợp lệ hoặc đã bị khóa bởi Google.')
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  })

  it('reports a wrapped provider validation error without retrying the create request', async () => {
    apiClient.post.mockRejectedValueOnce({
      status: 503,
      data: { detail: 'AI Service error (BadRequest): {"detail":"400 INVALID_ARGUMENT: API_KEY_INVALID"}' },
    })

    await expect(adminAiKeyService.createKey({ key_name: 'Test', api_key: 'invalid-test-key' })).rejects.toMatchObject({
      status: 503,
      errorCode: 'API_KEY_INVALID',
      message: 'Khóa kết nối không hợp lệ. Vui lòng kiểm tra khóa và thử lại.',
    })
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  })
})
