import { describe, it, expect, vi, beforeEach } from 'vitest'
import { expertSearchConfigService } from '@/services/expertSearchConfigService'
import { apiClient } from '@/services/apiClient'

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
  },
}))

describe('expertSearchConfigService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches and updates admin expert search config including topFeaturedExpertsLimit', async () => {
    const mockConfig = {
      defaultSortBy: 'Recommended',
      topFeaturedExpertsLimit: 8,
      requireVerifiedCertificate: true,
      featuredSpecializationIds: [1, 3],
      allowedSortOptions: ['Recommended', 'RatingDesc'],
      searchableFields: {
        searchInFullName: true,
        searchInJobTitle: true,
        searchInCompanyName: false,
        searchInBio: false,
        searchInSpecializations: true,
        searchInCertificates: true,
      },
      rankingWeights: {
        ratingWeight: 0.35,
        completedConsultationsWeight: 0.25,
        reviewsCountWeight: 0.15,
        slotAvailabilityWeight: 0.15,
        verifiedCertificateWeight: 0.1,
      },
    }

    apiClient.get.mockResolvedValueOnce({ data: { success: true, data: mockConfig } })
    const cfg = await expertSearchConfigService.getConfig()
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/admin/expert-search-configs')
    expect(cfg.topFeaturedExpertsLimit).toBe(8)

    apiClient.put.mockResolvedValueOnce({ data: { success: true, data: mockConfig } })
    const saved = await expertSearchConfigService.updateConfig(mockConfig)
    expect(apiClient.put).toHaveBeenCalledWith('/api/v1/admin/expert-search-configs', mockConfig)
    expect(saved.topFeaturedExpertsLimit).toBe(8)
  })

  it('calls GET /api/v1/experts/featured without hardcoded count so BE applies Admin config', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: { success: true, data: [{ id: 'exp-1', fullName: 'Chuyên gia A' }] },
    })

    const featured = await expertSearchConfigService.getFeaturedExperts()
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/experts/featured', undefined)
    expect(featured).toHaveLength(1)
  })

  it('calls GET /api/v1/experts/sort-options and GET /api/v1/experts for live preview', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          defaultSortBy: 'RatingDesc',
          options: [{ value: 'RatingDesc', code: 1, label: 'Đánh giá sao cao nhất', isDefault: true }],
        },
      },
    })
    const sortRes = await expertSearchConfigService.getPublicSortOptions()
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/experts/sort-options')
    expect(sortRes.defaultSortBy).toBe('RatingDesc')

    apiClient.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: { items: [], pagination: { page: 1, pageSize: 6, totalItems: 0, totalPages: 0 } },
      },
    })
    const searchRes = await expertSearchConfigService.searchExperts({ keyword: 'TNCN', page: 1 })
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/experts', {
      params: { keyword: 'TNCN', page: 1 },
    })
    expect(searchRes.items).toEqual([])
  })
})
