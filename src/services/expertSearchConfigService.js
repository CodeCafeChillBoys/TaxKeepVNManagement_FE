import { apiClient } from './apiClient'
import { pickApiErrorMessage } from '@/utils/apiErrorCatalog'

function unwrap(res, fallbackMsg) {
  const body = res?.data !== undefined ? res.data : res
  if (body?.success === false) {
    throw new Error(pickApiErrorMessage(body?.errorCode, body?.message, fallbackMsg))
  }
  return body?.data !== undefined ? body.data : body
}

/**
 * Service quản trị cấu hình tìm kiếm & thuật toán đề xuất chuyên gia (Admin)
 * Kết nối trực tiếp các API có sẵn của Backend:
 * - GET/PUT/POST /api/v1/admin/expert-search-configs
 * - GET          /api/v1/experts/sort-options
 * - GET          /api/v1/experts/featured
 * - GET          /api/v1/experts
 */
export const expertSearchConfigService = {
  /**
   * Lấy cấu hình tiêu chí tìm kiếm, sắp xếp, giới hạn Top đề xuất và trọng số xếp hạng hiện tại
   * GET /api/v1/admin/expert-search-configs
   */
  getConfig: async () => {
    const res = await apiClient.get('/api/v1/admin/expert-search-configs')
    return unwrap(res, 'Không thể tải cấu hình tìm kiếm và đề xuất chuyên gia.')
  },

  /**
   * Cập nhật cấu hình tiêu chí tìm kiếm, giới hạn Top đề xuất và trọng số xếp hạng
   * PUT /api/v1/admin/expert-search-configs
   */
  updateConfig: async (payload) => {
    const res = await apiClient.put('/api/v1/admin/expert-search-configs', payload)
    return unwrap(res, 'Không thể cập nhật cấu hình tìm kiếm và đề xuất chuyên gia.')
  },

  /**
   * Khôi phục cấu hình về giá trị mặc định của hệ thống từ Backend
   * POST /api/v1/admin/expert-search-configs/reset-defaults
   */
  resetDefaults: async () => {
    const res = await apiClient.post('/api/v1/admin/expert-search-configs/reset-defaults')
    return unwrap(res, 'Không thể khôi phục cấu hình mặc định.')
  },

  /**
   * Lấy cấu hình tùy chọn sắp xếp public đang trả cho ứng dụng người dùng
   * GET /api/v1/experts/sort-options
   */
  getPublicSortOptions: async () => {
    const res = await apiClient.get('/api/v1/experts/sort-options')
    return unwrap(res, 'Không thể tải tiêu chí sắp xếp chuyên gia.')
  },

  /**
   * Lấy danh sách chuyên gia đề xuất nổi bật theo đúng cấu hình TopFeaturedExpertsLimit & RankingWeights trên Backend
   * GET /api/v1/experts/featured (không truyền count để Backend tự áp dụng TopFeaturedExpertsLimit)
   */
  getFeaturedExperts: async (count) => {
    const params = Number.isInteger(count) && count > 0 ? { count } : undefined
    const res = await apiClient.get('/api/v1/experts/featured', params ? { params } : undefined)
    return unwrap(res, 'Không thể tải danh sách chuyên gia đề xuất.')
  },

  /**
   * Tra cứu danh sách chuyên gia thực tế áp dụng cấu hình tìm kiếm hiện hành của Admin
   * GET /api/v1/experts
   */
  searchExperts: async (params) => {
    const res = await apiClient.get('/api/v1/experts', params ? { params } : undefined)
    return unwrap(res, 'Không thể tìm kiếm danh sách chuyên gia.')
  },
}
