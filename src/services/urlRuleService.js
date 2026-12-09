import { apiClient } from './apiClient'
const BASE = '/api/v1/admin/url-rules'

const normalizeRule = (rule) => {
  if (!rule || typeof rule !== 'object') return rule
  const isAct = Boolean(rule.isActive ?? rule.is_active ?? true)
  return {
    ...rule,
    isActive: isAct,
    is_active: isAct,
  }
}

const getRuleById = async (id) => {
  const res = await apiClient.get(`${BASE}/${encodeURIComponent(id)}`)
  return normalizeRule(res?.data || res?.value || res)
}

export const urlRuleService = {
  /**
   * GET /api/v1/admin/url-rules
   * Lấy danh sách các quy tắc kiểm tra URL
   * @param {boolean} [activeOnly=false] - Chỉ lấy các quy tắc đang kích hoạt
   * @returns {Promise<Array>}
   */
  getRules: async (activeOnly = false) => {
    const res = await apiClient.get(BASE, { params: { activeOnly } })
    const list = Array.isArray(res) ? res : (res?.data || res?.value || res?.items || [])
    if (!Array.isArray(list)) return []

    // AI đã lọc bản ghi xóa mềm ở danh sách, không cần gọi chi tiết từng rule (tránh 404)
    return list
      .map(normalizeRule)
      .filter((rule) => rule && !rule.isDeleted && !rule.is_deleted)
  },

  /**
   * GET /api/v1/admin/url-rules/{id}
   * Xem chi tiết một quy tắc URL
   * @param {string} id - Mã định danh quy tắc (UUID)
   * @returns {Promise<Object>}
   */
  getRuleById,

  /**
   * POST /api/v1/admin/url-rules
   * Admin thêm tên miền nguồn kiểm tra URL
   * @param {Object} payload - { name, domain, description, is_active / isActive }
   * @returns {Promise<Object>}
   */
  createRule: async (payload) => {
    const body = {
      name: payload.name?.trim(),
      domain: payload.domain?.trim(),
      description: payload.description?.trim() || null,
      isActive: payload.isActive ?? payload.is_active ?? true,
    }
    const res = await apiClient.post(BASE, body)
    return normalizeRule(res?.data || res)
  },

  /**
   * PUT /api/v1/admin/url-rules/{id}
   * Admin cập nhật tên miền nguồn kiểm tra URL
   * @param {string} id - Mã định danh quy tắc (UUID)
   * @param {Object} payload - { name, domain, description, is_active / isActive }
   * @returns {Promise<Object>}
   */
  updateRule: async (id, payload) => {
    const body = {
      name: payload.name?.trim(),
      domain: payload.domain?.trim(),
      description: payload.description?.trim() || null,
      isActive: payload.isActive ?? payload.is_active ?? true,
    }
    const res = await apiClient.put(`${BASE}/${encodeURIComponent(id)}`, body)
    return normalizeRule(res?.data || res)
  },

  /**
   * DELETE /api/v1/admin/url-rules/{id}
   * Admin xóa một quy tắc kiểm tra URL
   * @param {string} id - Mã định danh quy tắc (UUID)
   * @returns {Promise<Object>}
   */
  deleteRule: async (id) => {
    return apiClient.delete(`${BASE}/${encodeURIComponent(id)}`)
  },
}
