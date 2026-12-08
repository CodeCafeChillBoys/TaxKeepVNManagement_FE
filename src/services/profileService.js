import { apiClient } from './apiClient'

export const PROFILE_API_PATH = '/api/v1/profile'

/**
 * Service thao tác với Hồ sơ cá nhân (Profile)
 * Gateway chuyển /api/v1/profile tới ProfileController.
 */
export const profileService = {
  /**
   * Lấy thông tin hồ sơ cá nhân người dùng đang đăng nhập
   */
  getProfile: async () => {
    const res = await apiClient.get(PROFILE_API_PATH)
    return res?.data || res
  },

  /**
   * Cập nhật thông tin hồ sơ cá nhân
   * @param {Object} data - { fullName, phoneNumber, address, dateOfBirth, taxIdNumber, taxCode, isTaxRegisteredConfirmed }
   */
  updateProfile: async (data) => {
    const taxId = data.taxIdNumber || data.taxCode || null
    const is12DigitCccdTaxId = taxId && String(taxId).trim().length === 12

    const payload = {
      fullName: data.fullName?.trim(),
      phoneNumber: data.phoneNumber?.trim() || null,
      address: data.address?.trim() || null,
      dateOfBirth: data.dateOfBirth || null,
      taxIdNumber: taxId ? String(taxId).trim() : null,
      isTaxRegisteredConfirmed:
        data.isTaxRegisteredConfirmed !== undefined
          ? data.isTaxRegisteredConfirmed
          : is12DigitCccdTaxId
          ? true
          : null,
    }

    const res = await apiClient.put(PROFILE_API_PATH, payload)
    return res?.data || res
  },
}
