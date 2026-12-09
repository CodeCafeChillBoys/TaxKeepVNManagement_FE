import { describe, expect, it, vi } from 'vitest'
import { apiClient } from './apiClient'
import { taxRuleService } from './taxRuleService'

vi.mock('./apiClient', () => ({ apiClient: vi.fn() }))

describe('tax rule routes through the backend', () => {
  it.each([
    ['createDependentRule', 'POST', '/id/dependent-rules'],
    ['updateDependentRule', 'PUT', '/dependent-rules/id'],
    ['deleteDependentRule', 'DELETE', '/dependent-rules/id'],
    ['addDependentRuleDocument', 'POST', '/dependent-rules/id/documents'],
    ['updateDependentRuleDocument', 'PUT', '/dependent-rules/documents/id'],
    ['deleteDependentRuleDocument', 'DELETE', '/dependent-rules/documents/id'],
  ])('%s uses the versioned admin route', async (operation, method, path) => {
    await taxRuleService[operation]('id', {})
    expect(apiClient).toHaveBeenLastCalledWith(expect.objectContaining({
      method,
      url: '/api/v1/admin/tax-rules' + path,
    }))
  })
})
