import { apiClient } from './apiClient'

const TAX_ADMIN_RULES_PATH = '/api/v1/admin/tax-rules'

/**
 * Phân tích và chuẩn hóa lỗi trả về từ Backend AI Service
 * @param {any} error - Đối tượng lỗi từ axios hoặc mạng
 * @returns {Error} - Đối tượng Error mở rộng chứa title, status, rawMessage, field, suggestion
 */
export function parseApiError(error) {
  const status = error.response?.status || 0
  const data = error.response?.data || {}
  const rawMsg =
    data.message ||
    data.TaxYear ||
    data.SourceUrl ||
    (typeof data.detail === 'string'
      ? data.detail
      : Array.isArray(data.detail)
      ? data.detail.map((d) => d.msg).join('; ')
      : null) ||
    error.message ||
    'Đã có lỗi xảy ra khi kết nối máy chủ.'

  let friendlyMessage = rawMsg
  let field = null
  let title = 'Thông báo hệ thống'
  let suggestion = ''

  if (!error.response) {
    title = 'Không thể kết nối máy chủ'
    friendlyMessage =
      'Không thể gửi yêu cầu tới máy chủ xử lý văn bản. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau.'
    suggestion = 'Vui lòng liên hệ quản trị viên để kiểm tra trạng thái dịch vụ.'
  } else if (status === 409) {
    title = 'Trùng lặp dữ liệu năm tính thuế'
    if (
      rawMsg.includes('tax year already exists') ||
      rawMsg.includes('TAX_RULE_SET_EXISTS')
    ) {
      field = 'taxYear'
      friendlyMessage =
        'Năm tính thuế này đã có bộ quy tắc thuế tồn tại trên hệ thống.'
      suggestion =
        'Khắc phục: Vui lòng thay đổi Năm tính thuế sang năm khác (ví dụ: 2025, 2027) hoặc cập nhật bộ quy tắc hiện có.'
    } else if (
      rawMsg.includes('rule code already exists') ||
      rawMsg.includes('ruleCode') ||
      rawMsg.includes('Duplicate ruleCode')
    ) {
      friendlyMessage =
        'Mã quy tắc thuế trích xuất từ văn bản bị trùng lặp với quy tắc đã có trên hệ thống.'
      suggestion =
        'Khắc phục: Kiểm tra lại các điều khoản trong văn bản hoặc cập nhật quy tắc hiện có.'
    } else if (rawMsg.includes('name already exists')) {
      field = 'name'
      friendlyMessage = 'Tên bộ quy tắc thuế này đã tồn tại trên hệ thống.'
      suggestion = 'Khắc phục: Vui lòng nhập tên văn bản quy phạm khác để phân biệt.'
    } else {
      friendlyMessage =
        'Dữ liệu văn bản hoặc quy tắc gửi lên bị trùng lặp với dữ liệu hiện có trên hệ thống.'
      suggestion = 'Khắc phục: Vui lòng kiểm tra lại thông tin gửi lên hoặc chọn năm khác.'
    }
  } else if (status === 400) {
    title = 'Thông tin chưa hợp lệ'
    if (rawMsg.includes('adminId')) {
      field = 'adminId'
      friendlyMessage = 'Mã định danh quản trị viên không hợp lệ.'
      suggestion = 'Khắc phục: Vui lòng đăng nhập lại tài khoản quản trị viên.'
    } else if (
      data.TaxYear ||
      rawMsg.includes('TaxYear') ||
      rawMsg.includes('Tax year must be a valid year')
    ) {
      field = 'taxYear'
      friendlyMessage =
        'Năm tính thuế không hợp lệ. Vui lòng nhập số năm hợp lệ từ 1900 đến 2100.'
    } else if (data.SourceUrl || rawMsg.includes('SourceUrl')) {
      field = 'sourceUrl'
      friendlyMessage =
        'Nguồn văn bản không đúng định dạng liên kết (phải bắt đầu bằng http:// hoặc https://).'
    } else if (rawMsg.includes('PDF') || rawMsg.includes('file')) {
      field = 'file'
      friendlyMessage = rawMsg.includes('exceed')
        ? 'Dung lượng tệp PDF vượt quá giới hạn tối đa 20 MB.'
        : 'Tệp tải lên không hợp lệ hoặc không đúng định dạng PDF.'
    } else if (rawMsg.includes('No tax rule information could be extracted')) {
      friendlyMessage =
        'Không thể trích xuất quy tắc thuế nào từ văn bản PDF. Tệp có thể là trang trắng, bản quét mờ hoặc không chứa điều khoản thuế.'
      suggestion = 'Khắc phục: Thử lại với tài liệu PDF có nội dung văn bản rõ ràng.'
    } else if (rawMsg.includes('Some required tax rule fields could not be extracted')) {
      friendlyMessage =
        'Hệ thống không trích xuất đủ các trường quy tắc thuế bắt buộc từ văn bản.'
      suggestion = 'Khắc phục: Kiểm tra lại văn bản có đầy đủ biểu thuế hoặc điều kiện người phụ thuộc không.'
    } else if (
      rawMsg.includes('StringDataRightTruncation') ||
      rawMsg.includes('value too long for type character varying') ||
      rawMsg.includes('character varying')
    ) {
      title = 'Dữ liệu văn bản vượt quá quy định'
      friendlyMessage =
        'Tên hoặc nội dung một quy tắc do hệ thống trích xuất từ văn bản dài hơn quy định chuẩn.'
      suggestion =
        'Khắc phục: Vui lòng kiểm tra lại văn bản nguồn hoặc liên hệ quản trị viên để chuẩn hóa cấu trúc dữ liệu.'
    }
  } else if (status === 422) {
    title = 'Dữ liệu gửi lên chưa hợp lệ'
    friendlyMessage = Array.isArray(data.detail)
      ? data.detail
          .map((d) => {
            const loc = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : ''
            return loc ? `${loc}: ${d.msg}` : d.msg
          })
          .join('; ')
      : rawMsg || 'Dữ liệu không đúng định dạng hệ thống yêu cầu.'
  } else if (status === 404) {
    title = 'Không tìm thấy dữ liệu'
    friendlyMessage = 'Bộ quy tắc thuế hoặc tài liệu yêu cầu không tồn tại trên hệ thống.'
  } else if (status === 500) {
    title = 'Sự cố xử lý hệ thống'
    friendlyMessage =
      'Hệ thống gặp sự cố trong quá trình phân tích văn bản hoặc cập nhật quy tắc thuế.'
    suggestion = 'Khắc phục: Vui lòng thử lại sau giây lát hoặc kiểm tra tính hợp lệ của tệp văn bản.'
  }

  const err = new Error(friendlyMessage, { cause: error })
  err.title = title
  err.status = status
  err.rawMessage = rawMsg
  err.field = field
  err.suggestion = suggestion
  err.data = data
  return err
}

/**
 * Phân giải adminId từ bộ nhớ cục bộ hoặc JWT token
 * @returns {string|null}
 */
export function getStoredAdminId() {
  try {
    const rawUser =
      localStorage.getItem('taxkeep_user') ||
      sessionStorage.getItem('taxkeep_user')
    if (rawUser) {
      const parsed = JSON.parse(rawUser)
      if (parsed.userId || parsed.id) return parsed.userId || parsed.id
    }
    const token =
      localStorage.getItem('taxkeep_token') ||
      sessionStorage.getItem('taxkeep_token')
    if (token) {
      const parts = token.split('.')
      if (parts.length === 3) {
        const payload = JSON.parse(
          atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
        )
        return (
          payload.nameid ||
          payload.sub ||
          payload.adminId ||
          payload.userId ||
          payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ||
          null
        )
      }
    }
  } catch {
    // Bỏ qua nếu giải mã thất bại
  }
  return null
}

const requestTaxRules = async (method, url, data) => {
  try {
    return await apiClient({ method, url, data, timeout: 90000 })
  } catch (error) {
    throw parseApiError(error)
  }
}

export const taxRuleService = {
  /**
   * Lấy danh sách tất cả các bộ quy tắc thuế đã lưu trong CSDL
   * @returns {Promise<Array>}
   */
  getAllRuleSets: async () => {
    return requestTaxRules('GET', TAX_ADMIN_RULES_PATH)
  },

  /**
   * Lấy chi tiết bộ quy tắc thuế theo năm tính thuế
   * @param {number|string} taxYear
   * @returns {Promise<Object>}
   */
  getRuleSetByYear: async (taxYear) => {
    return requestTaxRules('GET', `${TAX_ADMIN_RULES_PATH}/year/${encodeURIComponent(taxYear)}`)
  },

  /**
   * Lấy chi tiết toàn bộ nội dung của bộ quy tắc thuế (Tax Rule Set, Rules & Dependent Rules)
   * @param {string} ruleSetId - UUID của bộ quy tắc thuế
   * @returns {Promise<Object>}
   */
  getRuleSetDetail: async (ruleSetId) => {
    return requestTaxRules('GET', `${TAX_ADMIN_RULES_PATH}/${encodeURIComponent(ruleSetId)}`)
  },

  /**
   * Cập nhật thông tin bộ quy tắc thuế, năm tính thuế hoặc các quy tắc con
   * @param {string} ruleSetId - UUID của bộ quy tắc thuế
   * @param {Object} payload - Dữ liệu cập nhật { name, taxYear, effectiveFrom, effectiveTo, status, taxRules, dependentRules }
   * @returns {Promise<Object>}
   */
  updateRuleSet: async (ruleSetId, payload) => {
    return requestTaxRules('PUT', `${TAX_ADMIN_RULES_PATH}/${encodeURIComponent(ruleSetId)}`, payload)
  },

  /**
   * Phê duyệt TaxRuleSet sang Active
   * @param {string} ruleSetId - UUID của bộ quy tắc thuế
   */
  approveRuleSet: async (ruleSetId) => {
    return requestTaxRules('POST', `${TAX_ADMIN_RULES_PATH}/${encodeURIComponent(ruleSetId)}/approve`)
  },

  /**
   * Thêm mới một tiêu chí người phụ thuộc (kèm danh mục giấy tờ yêu cầu) cho TaxRule cha
   * POST /api/v1/admin/tax-rules/{ruleId}/dependent-rules
   * @param {string} ruleId - UUID của TaxRule cha (vd: PIT_DEDUCTION_DEPENDENT)
   * @param {Object} payload - DependentRuleCreateRequest
   */
  createDependentRule: async (ruleId, payload) => {
    return requestTaxRules('POST', `${TAX_ADMIN_RULES_PATH}/${ruleId}/dependent-rules`, payload)
  },

  /**
   * Cập nhật tiêu chí người phụ thuộc (kèm đồng bộ danh mục giấy tờ yêu cầu)
   * PUT /api/v1/admin/tax-rules/dependent-rules/{dependentRuleId}
   * @param {string} dependentRuleId - UUID của DependentRule
   * @param {Object} payload - DependentRuleUpdateRequest
   */
  updateDependentRule: async (dependentRuleId, payload) => {
    return requestTaxRules('PUT', `${TAX_ADMIN_RULES_PATH}/dependent-rules/${dependentRuleId}`, payload)
  },

  /**
   * Xóa tiêu chí người phụ thuộc (cascade xóa luôn các giấy tờ yêu cầu thuộc tiêu chí)
   * DELETE /api/v1/admin/tax-rules/dependent-rules/{dependentRuleId}
   * @param {string} dependentRuleId - UUID của DependentRule
   */
  deleteDependentRule: async (dependentRuleId) => {
    return requestTaxRules('DELETE', `${TAX_ADMIN_RULES_PATH}/dependent-rules/${dependentRuleId}`)
  },

  /**
   * Thêm mới một giấy tờ yêu cầu cho tiêu chí người phụ thuộc
   * POST /api/v1/admin/tax-rules/dependent-rules/{dependentRuleId}/documents
   * @param {string} dependentRuleId - UUID của DependentRule
   * @param {Object} payload - RequiredDocumentCreateRequest
   */
  addDependentRuleDocument: async (dependentRuleId, payload) => {
    return requestTaxRules('POST', `${TAX_ADMIN_RULES_PATH}/dependent-rules/${dependentRuleId}/documents`, payload)
  },

  /**
   * Cập nhật thông tin một giấy tờ yêu cầu
   * PUT /api/v1/admin/tax-rules/dependent-rules/documents/{documentId}
   * @param {string} documentId - UUID của DependentRuleDocument
   * @param {Object} payload - RequiredDocumentUpdateRequest
   */
  updateDependentRuleDocument: async (documentId, payload) => {
    return requestTaxRules('PUT', `${TAX_ADMIN_RULES_PATH}/dependent-rules/documents/${documentId}`, payload)
  },

  /**
   * Xóa một giấy tờ yêu cầu của tiêu chí người phụ thuộc
   * DELETE /api/v1/admin/tax-rules/dependent-rules/documents/{documentId}
   * @param {string} documentId - UUID của DependentRuleDocument
   */
  deleteDependentRuleDocument: async (documentId) => {
    return requestTaxRules('DELETE', `${TAX_ADMIN_RULES_PATH}/dependent-rules/documents/${documentId}`)
  },
}
