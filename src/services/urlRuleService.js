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

    // The list includes soft-deleted rows, while the detail endpoint excludes them.
    const rules = await Promise.all(list.map(async (item) => {
      const rule = normalizeRule(item)
      if (!rule || rule.isDeleted || rule.is_deleted) return null
      if (rule.isActive) return rule
      try {
        return await getRuleById(rule.id)
      } catch (err) {
        if ((err.status ?? err.response?.status) === 404) return null
        throw err
      }
    }))
    return rules.filter(Boolean)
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
