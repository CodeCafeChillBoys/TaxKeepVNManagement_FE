import axios from 'axios'
import { pickApiErrorMessage } from '@/utils/apiErrorCatalog'

export const apiClient = axios.create({
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request Interceptor: Tự động đính kèm JWT Bearer Token
apiClient.interceptors.request.use(
  (config) => {
    if (config.baseURL || !/^\/(?:api|ai)\//.test(config.url ?? '')) {
      throw new Error('API requests must use a relative Gateway path.')
    }

    const token =
      localStorage.getItem('taxkeep_token') ||
      sessionStorage.getItem('taxkeep_token')

    if (token && !config.headers.Authorization) {
      config.headers.Authorization = 'Bearer ' + token 
    }

    // Khi gửi FormData trong trình duyệt, bắt buộc xóa Content-Type để runtime tự tạo multipart boundary
    if (config.data && (typeof FormData !== 'undefined' && config.data instanceof FormData)) {
      if (config.headers) {
        if (typeof config.headers.delete === 'function') {
          config.headers.delete('Content-Type')
          config.headers.delete('content-type')
        }
        delete config.headers['Content-Type']
        delete config.headers['content-type']
        config.headers['Content-Type'] = undefined
      }
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// Response Interceptor: Chuẩn hóa dữ liệu trả về và xử lý lỗi xác thực
apiClient.interceptors.response.use(
  (response) => {
    // Trả về trực tiếp body từ BE (ApiResponse<T>)
    return response.data
  },
  (error) => {
    const status = error.response?.status
    const data = error.response?.data
    const isLoginRequest = error.config?.url?.includes('/auth/login')

    const detailText =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
        ? data.detail
            .map((d) => {
              const loc = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : ''
              return loc && d?.msg ? `${loc}: ${d.msg}` : d?.msg || ''
            })
            .filter(Boolean)
            .join('; ')
        : ''
    const serverText =
      data?.message || data?.title || detailText || (typeof data === 'string' ? data : '')
    const fromCode = pickApiErrorMessage(data?.errorCode, serverText, '')
    let friendlyMessage = 'Đã có lỗi xảy ra khi kết nối máy chủ.'

    if (!error.response) {
      friendlyMessage = 'Không thể kết nối tới máy chủ hệ thống. Vui lòng kiểm tra lại kết nối mạng.'
    } else if (fromCode) {
      friendlyMessage = fromCode
    } else if (status === 401) {
      friendlyMessage = isLoginRequest
        ? 'Số CCCD hoặc mật khẩu không chính xác.'
        : 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.'
    } else if (status === 403) {
      friendlyMessage = 'Bạn không có quyền truy cập vào tài nguyên hoặc chức năng này.'
    } else if (status === 404) {
      friendlyMessage = 'Không tìm thấy tài nguyên yêu cầu trên máy chủ.'
    } else if (status >= 500) {
      friendlyMessage = 'Máy chủ hệ thống gặp sự cố. Vui lòng thử lại sau.'
    }

    const customError = new Error(friendlyMessage)
    customError.status = status
    customError.errorCode = data?.errorCode || null
    customError.data = data
    customError.errors = data?.errors
    customError.response = error.response

    // Nếu bị 401 Unauthorized do token hết hạn/bị thu hồi trên phiên đang hoạt động
    if (status === 401 && !isLoginRequest) {
      localStorage.removeItem('taxkeep_token')
      localStorage.removeItem('taxkeep_user')
      sessionStorage.removeItem('taxkeep_token')
      sessionStorage.removeItem('taxkeep_user')

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('taxkeep:unauthorized'))
      }
    }

    return Promise.reject(customError)
  }
)
