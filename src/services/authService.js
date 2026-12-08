import { apiClient } from './apiClient'
import { PROFILE_API_PATH } from './profileService'

const TOKEN_KEY = 'taxkeep_token'
const USER_KEY = 'taxkeep_user'

export const authService = {
  /**
   * Đăng nhập hệ thống bằng số CCCD và mật khẩu
   * Chuẩn Backend: POST /api/v1/auth/login
   * @param {Object} credentials
   * @param {string} credentials.citizenId - Số CCCD (12 chữ số)
   * @param {string} credentials.password - Mật khẩu
   * @param {boolean} [rememberMe=false] - Ghi nhớ đăng nhập
   * @returns {Promise<{ token: string, userId: string, fullName: string, email: string, citizenId: string, userRole: string, isVerified: boolean }>}
   */
  login: async ({ citizenId, password, rememberMe = false }) => {
    const payload = {
      citizenId: citizenId.trim(),
      password,
    }

    const response = await apiClient.post('/api/v1/auth/login', payload)

    // Chuẩn hóa dữ liệu trả về từ ApiResponse<AuthResponse>
    const rawData = response?.data || response
    const token = rawData?.token || response?.token
    const role = (rawData?.userRole || rawData?.role || '').trim()

    const authData = {
      ...rawData,
      token,
      userId: rawData?.userId || rawData?.id,
      id: rawData?.userId || rawData?.id,
      userRole: role,
      role: role,
    }

    if (token) {
      authService.saveAuthData(token, authData, rememberMe)
    }

    return authData
  },

  /**
   * Đăng ký tài khoản người nộp thuế mới
   * Chuẩn Backend: POST /api/v1/auth/register
   * @param {Object} registerData
   * @param {string} registerData.citizenId - Số CCCD (12 số)
   * @param {string} registerData.fullName - Họ và tên
   * @param {string} registerData.email - Email
   * @param {string} registerData.password - Mật khẩu (ít nhất 8 ký tự)
   * @param {string} [registerData.phoneNumber] - Số điện thoại
   * @param {string} [registerData.address] - Địa chỉ
   * @param {string} [registerData.dateOfBirth] - Ngày sinh (YYYY-MM-DD)
   */
  register: async (registerData) => {
    const payload = {
      citizenId: registerData.citizenId?.trim(),
      fullName: registerData.fullName?.trim(),
      email: registerData.email?.trim(),
      password: registerData.password,
      phoneNumber: registerData.phoneNumber?.trim() || null,
      address: registerData.address?.trim() || null,
      dateOfBirth: registerData.dateOfBirth || null,
    }

    const response = await apiClient.post('/api/v1/auth/register', payload)
    return response?.data || response
  },

  /**
   * 1. Xác minh email qua token trong link
   * Chuẩn Backend: GET /api/v1/auth/verify-email?token=string
   */
  verifyEmail: async (token) => {
    const response = await apiClient.get('/api/v1/auth/verify-email', {
      params: { token: (token || '').trim() },
    })
    return response?.data || response
  },

  /**
   * 2. Gửi lại mail xác minh
   * Chuẩn Backend: POST /api/v1/auth/resend-verification
   */
  resendVerification: async (email) => {
    const response = await apiClient.post('/api/v1/auth/resend-verification', {
      email: (email || '').trim().toLowerCase(),
    })
    return response?.data || response
  },

  /**
   * 3. Yêu cầu quên mật khẩu
   * Chuẩn Backend: POST /api/v1/auth/forgot-password
   */
  forgotPassword: async (email) => {
    const response = await apiClient.post('/api/v1/auth/forgot-password', {
      email: (email || '').trim().toLowerCase(),
    })
    return response?.data || response
  },

  /**
   * 4. Validate token đặt lại mật khẩu
   * Chuẩn Backend: GET /api/v1/auth/validate-reset-token?token=string
   */
  validateResetToken: async (token) => {
    const response = await apiClient.get('/api/v1/auth/validate-reset-token', {
      params: { token: (token || '').trim() },
    })
    return response?.data || response
  },

  /**
   * 5. Đặt lại mật khẩu mới
   * Chuẩn Backend: POST /api/v1/auth/reset-password
   */
  resetPassword: async ({ token, newPassword, confirmNewPassword }) => {
    const response = await apiClient.post('/api/v1/auth/reset-password', {
      token: (token || '').trim(),
      newPassword,
      confirmNewPassword: confirmNewPassword || newPassword,
    })
    return response?.data || response
  },

  /**
   * Bóc tách thông tin CCCD khi đăng ký (eKYC / Onboarding)
   * Chuẩn Backend: POST /api/v1/auth/cccd-extractions
   * @param {File} file - Mặt trước CCCD
   * @param {File} [backFile] - Mặt sau CCCD
   */
  extractCccd: async (file, backFile = null) => {
    const formData = new FormData()
    formData.append('File', file)
    if (backFile) {
      formData.append('BackFile', backFile)
    }

    const response = await apiClient.post('/api/v1/auth/cccd-extractions', formData, {
      headers: {
        'Content-Type': undefined,
      },
    })
    return response?.data || response
  },

  /**
   * Đăng xuất khỏi hệ thống & thu hồi JWT token trên BE
   * Chuẩn Backend: POST /api/v1/auth/logout (yêu cầu Authorization Bearer)
   */
  logout: async () => {
    try {
      await apiClient.post('/api/v1/auth/logout')
    } catch {
      // Bỏ qua lỗi khi thu hồi phiên trên máy chủ
    } finally {
      authService.clearAuth()
    }
  },

  /**
   * Đổi mật khẩu người dùng (yêu cầu ConfirmNewPassword theo DTO BE)
   * Chuẩn Backend: PUT /api/v1/auth/change-password
   * @param {Object} data
   * @param {string} data.currentPassword
   * @param {string} data.newPassword
   * @param {string} [data.confirmNewPassword]
   */
  changePassword: async ({ currentPassword, newPassword, confirmNewPassword }) => {
    const payload = {
      currentPassword,
      newPassword,
      confirmNewPassword: confirmNewPassword || newPassword,
    }
    const response = await apiClient.put('/api/v1/auth/change-password', payload)
    return response?.data || response
  },

  /**
   * Lấy thông tin hồ sơ cá nhân của người dùng đang đăng nhập
   * Gateway: GET /api/v1/profile
   */
  getProfile: async () => {
    const response = await apiClient.get(PROFILE_API_PATH)
    return response?.data || response
  },

  /**
   * Cập nhật hồ sơ cá nhân
   * Gateway: PUT /api/v1/profile
   * @param {Object} profileData
   */
  updateProfile: async (profileData) => {
    const response = await apiClient.put(PROFILE_API_PATH, profileData)
    return response?.data || response
  },

  /**
   * Kiểm tra xem JWT token đã hết hạn hay chưa
   * @param {string} token
   * @returns {boolean}
   */
  isTokenExpired: (token) => {
    if (!token) return true
    try {
      const parts = token.split('.')
      if (parts.length !== 3) return true
      const payload = JSON.parse(
        atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
      )
      if (!payload.exp) return false
      // Trả về true nếu thời điểm hiện tại >= exp (giây -> mili giây)
      return Date.now() >= payload.exp * 1000
    } catch {
      return true
    }
  },

  /**
   * Lưu token và user info vào Storage (localStorage hoặc sessionStorage)
   */
  saveAuthData: (token, user, rememberMe = false) => {
    const storage = rememberMe ? localStorage : sessionStorage
    // Xóa ở storage đối diện để tránh xung đột
    const altStorage = rememberMe ? sessionStorage : localStorage
    altStorage.removeItem(TOKEN_KEY)
    altStorage.removeItem(USER_KEY)

    storage.setItem(TOKEN_KEY, token)
    storage.setItem(USER_KEY, JSON.stringify(user))
  },

  /**
   * Lấy JWT token hiện tại
   */
  getToken: () => {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || null
  },

  /**
   * Lấy dữ liệu user hiện tại đã lưu
   */
  getUser: () => {
    const rawUser =
      localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY)
    if (!rawUser) return null
    try {
      return JSON.parse(rawUser)
    } catch {
      return null
    }
  },

  /**
   * Kiểm tra xem user đã đăng nhập chưa và token còn hạn hay không
   */
  isAuthenticated: () => {
    const token = authService.getToken()
    return Boolean(token && !authService.isTokenExpired(token))
  },

  /**
   * Xóa thông tin đăng nhập khỏi tất cả Storage
   */
  clearAuth: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(USER_KEY)
  },
}
