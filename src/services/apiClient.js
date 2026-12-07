import axios from 'axios'
import { pickApiErrorMessage } from '@/utils/apiErrorCatalog'

const getManagementApiUrl = () => {
  const envUrl = (
    import.meta.env.VITE_API_GATEWAY_URL ||
    import.meta.env.VITE_MANAGEMENT_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    ''
  ).trim();

  // Khi web chạy trên HTTPS (vd: Vercel):
  // Trình duyệt chặn 100% các request HTTP (Mixed Content).
  // Do đó, nếu envUrl là HTTP (không có SSL https://), client BẮT BUỘC phải dùng ''
  // để gọi cùng origin và chuyển tiếp an toàn qua Vercel Reverse Proxy Rewrites.
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    if (!envUrl.startsWith('https://')) {
      return '';
    }
  }

  // Hỗ trợ đường dẫn tương đối (vd: /api khi dùng Reverse Proxy / Rewrites trên Vercel)
  if (envUrl.startsWith('/')) {
    return envUrl.replace(/\/+$/, '');
  }

  const isLocalEnvUrl =
    !envUrl ||
    envUrl.includes('://localhost') ||
    envUrl.includes('://127.0.0.1');

  if (!isLocalEnvUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    // Khi deploy trên cloud như Vercel (không phải localhost hoặc IP nội bộ LAN)
    const isCloudHost =
      host.endsWith('.vercel.app') ||
      (!host.includes('localhost') && !/^(\d{1,3}\.){3}\d{1,3}$/.test(host));

    if (isCloudHost) {
      return '';
    }

    if (host !== 'localhost' && host !== '127.0.0.1') {
      const portMatch = envUrl?.match(/:(\d+)/);
      const port = portMatch ? portMatch[1] : '5000';
      return `${window.location.protocol}//${host}:${port}`;
    }
  }

  return (envUrl || 'http://localhost:5000').replace(/\/+$/, '');
};

export const MANAGEMENT_API_URL = getManagementApiUrl();

export const apiClient = axios.create({
  baseURL: MANAGEMENT_API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request Interceptor: Tự động đính kèm JWT Bearer Token
apiClient.interceptors.request.use(
  (config) => {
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
