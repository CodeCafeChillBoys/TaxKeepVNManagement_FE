import { apiClient } from './apiClient'
import { pickApiErrorMessage } from '@/utils/apiErrorCatalog'
import { AI_KEY_STATUS_MAP, AI_PROVIDER_LABELS } from '@/utils/configDataTypeUtils'

const GATEWAY_AI_KEYS_PATH = '/ai/api/ai-keys'
const ADMIN_AI_KEYS_PATH = '/api/v1/admin/ai-keys'
const DIRECT_AI_KEYS_PATH = '/api/ai-keys'
const INVALID_KEY = 'API_KEY_INVALID'

function extractNestedDetail(rawDetail) {
  if (!rawDetail) return ''
  if (Array.isArray(rawDetail)) {
    return rawDetail
      .map((d) => {
        const loc = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : ''
        return loc && d?.msg ? `${loc}: ${d.msg}` : d?.msg || ''
      })
      .filter(Boolean)
      .join('; ')
  }
  if (typeof rawDetail !== 'string') return ''

  const jsonStart = rawDetail.indexOf('{')
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawDetail.slice(jsonStart))
      const inner = extractNestedDetail(parsed?.detail) || parsed?.message
      if (inner) return inner
    } catch {
      // Bỏ qua nếu không phải chuỗi JSON lồng nhau
    }
  }
  return rawDetail.trim()
}

function normalizeError(err, fallbackMsg) {
  const data = err?.data || err?.response?.data
  const detailMsg = extractNestedDetail(data?.detail)
  const rawMessage = detailMsg || data?.message || err?.message || ''
  const invalidKey = isInvalidKeyError(err)
  const resolved = invalidKey
    ? 'Khóa kết nối không hợp lệ. Vui lòng kiểm tra khóa và thử lại.'
    : pickApiErrorMessage(data?.errorCode || err?.errorCode, rawMessage, fallbackMsg)
  const wrapped = new Error(resolved || fallbackMsg)
  wrapped.status = err?.status || err?.response?.status
  wrapped.errorCode = invalidKey ? INVALID_KEY : data?.errorCode || err?.errorCode || null
  wrapped.data = data
  return wrapped
}

function unwrap(res, fallbackMsg) {
  const body = res?.data !== undefined && res?.success !== undefined ? res : (res?.data ?? res)
  if (body?.success === false) {
    throw new Error(
      pickApiErrorMessage(
        body?.errorCode || body?.errors?.errorCode,
        extractNestedDetail(body?.detail) || body?.message,
        fallbackMsg
      )
    )
  }
  return body?.data !== undefined ? body.data : body
}

function normalizeKey(item) {
  if (!item || typeof item !== 'object') return item
  return {
    id: item.id,
    provider: String(item.provider || 'GEMINI').toUpperCase(),
    key_name: item.key_name ?? item.keyName ?? '',
    priority: Number(item.priority ?? 1),
    is_active: Boolean(item.is_active ?? item.isActive ?? true),
    status: String(item.status || 'ACTIVE').toUpperCase(),
    request_count: Number(item.request_count ?? item.requestCount ?? 0),
    last_used_at: item.last_used_at ?? item.lastUsedAt ?? null,
    cooldown_until: item.cooldown_until ?? item.cooldownUntil ?? null,
    created_at: item.created_at ?? item.createdAt ?? null,
  }
}

function isHtmlFallbackResponse(res) {
  return typeof res === 'string' && res.trim().startsWith('<')
}

function isInvalidKeyError(err) {
  const data = err?.data ?? err?.response?.data
  const detail = extractNestedDetail(data?.detail)
  return (data?.errorCode ?? err?.errorCode) === INVALID_KEY || /\bAPI_KEY_INVALID\b/.test(detail)
}

function isRouteFallbackError(err) {
  if (!err || isInvalidKeyError(err)) return false
  const status = err?.status || err?.response?.status
  if (!err?.response || status === 404 || status === 502 || status === 504) {
    return true
  }
  if (status === 503) {
    const detail = String(err?.data?.detail || err?.response?.data?.detail || '')
    const hasInnerClientError = /BadRequest|UnprocessableEntity|NotFound|400|404|422/i.test(detail)
    return !hasInnerClientError
  }
  return false
}

async function requestAiKeys(method, suffix = '', data = undefined) {
  const candidateBases = [GATEWAY_AI_KEYS_PATH, ADMIN_AI_KEYS_PATH, DIRECT_AI_KEYS_PATH]
  let lastError = null

  for (let i = 0; i < candidateBases.length; i += 1) {
    const url = `${candidateBases[i]}${suffix}`
    try {
      const res = await apiClient({
        method,
        url,
        ...(data !== undefined ? { data } : {}),
      })
      if (isHtmlFallbackResponse(res) && i < candidateBases.length - 1) {
        continue
      }
      return res
    } catch (err) {
      lastError = err
      if (isRouteFallbackError(err) && i < candidateBases.length - 1) {
        continue
      }
      throw err
    }
  }

  throw lastError
}

/**
 * Service quản trị danh sách & cấu hình khóa kết nối dịch vụ AI trên hệ thống (Admin)
 * Đồng bộ qua ApiGateway (/ai/api/ai-keys) và AdminAiKeyController (/api/v1/admin/ai-keys)
 */
export const adminAiKeyService = {
  /**
   * Lấy danh sách toàn bộ khóa kết nối dịch vụ AI trong hệ thống
   */
  getAllKeys: async () => {
    const fallbackMsg = 'Không thể tải danh sách khóa kết nối dịch vụ.'
    try {
      const res = await requestAiKeys('GET')
      const data = unwrap(res, fallbackMsg)
      const list = Array.isArray(data) ? data : (data?.items || [])
      return list.map(normalizeKey)
    } catch (err) {
      throw normalizeError(err, fallbackMsg)
    }
  },

  /**
   * Thêm mới khóa kết nối dịch vụ vào hệ thống (BE tự động kiểm tra khóa trước khi lưu)
   */
  createKey: async (payload) => {
    const fallbackMsg = 'Không thể tạo mới khóa kết nối dịch vụ.'
    const rawProvider = String(payload.provider || 'GEMINI').trim().toUpperCase()
    const provider = AI_PROVIDER_LABELS[rawProvider] ? rawProvider : 'GEMINI'
    const body = {
      key_name: payload.key_name?.trim(),
      api_key: payload.api_key?.trim(),
      provider,
      priority: Number(payload.priority ?? 1),
    }

    try {
      const res = await requestAiKeys('POST', '', body)
      const created = normalizeKey(unwrap(res, fallbackMsg))

      // BE create_key mặc định tạo mới với is_active = true; đồng bộ lại nếu Admin bỏ chọn kích hoạt ngay
      if (payload.is_active === false && created?.id) {
        return await adminAiKeyService.updateKey(created.id, { is_active: false })
      }
      return created
    } catch (err) {
      throw normalizeError(err, fallbackMsg)
    }
  },

  /**
   * Admin cập nhật cấu hình khóa kết nối (Tên gợi nhớ, Độ ưu tiên, Bật/Tắt kích hoạt)
   */
  updateKey: async (id, payload) => {
    const fallbackMsg = 'Không thể cập nhật khóa kết nối dịch vụ.'
    const body = {}
    if (payload.key_name !== undefined) body.key_name = payload.key_name.trim()
    if (payload.priority !== undefined) body.priority = Number(payload.priority)
    if (payload.is_active !== undefined) body.is_active = Boolean(payload.is_active)
    if (payload.status !== undefined) {
      const upperStatus = String(payload.status).trim().toUpperCase()
      if (AI_KEY_STATUS_MAP[upperStatus]) {
        body.status = upperStatus
      }
    }

    try {
      const res = await requestAiKeys('PUT', `/${encodeURIComponent(id)}`, body)
      return normalizeKey(unwrap(res, fallbackMsg))
    } catch (err) {
      throw normalizeError(err, fallbackMsg)
    }
  },

  /**
   * Bật/Tắt nhanh trạng thái kích hoạt của khóa kết nối
   */
  toggleActive: async (id, currentStatus) => {
    return adminAiKeyService.updateKey(id, { is_active: !currentStatus })
  },

  /**
   * Admin xóa khóa kết nối khỏi hệ thống
   */
  deleteKey: async (id) => {
    const fallbackMsg = 'Không thể xóa khóa kết nối dịch vụ.'
    try {
      const res = await requestAiKeys('DELETE', `/${encodeURIComponent(id)}`)
      return unwrap(res, fallbackMsg)
    } catch (err) {
      throw normalizeError(err, fallbackMsg)
    }
  },
}
