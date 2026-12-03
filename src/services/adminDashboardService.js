import { apiClient } from './apiClient'
import { pickApiErrorMessage } from '@/utils/apiErrorCatalog'

const BASE = '/api/v1/admin/dashboard'

function unwrap(res, fallbackMsg) {
  const body = res?.data !== undefined ? res.data : res
  if (body?.success === false) {
    const err = new Error(pickApiErrorMessage(body?.errorCode, body?.message, fallbackMsg))
    err.errorCode = body?.errorCode
    err.status = res?.status
    throw err
  }
  return body?.data !== undefined ? body.data : body
}

function withAuthError(error, fallbackMsg) {
  const status = error?.response?.status || error?.status
  const code = error?.response?.data?.errorCode || error?.errorCode
  const message =
    status === 401 || status === 403
      ? 'Bạn không có quyền xem dữ liệu này'
      : pickApiErrorMessage(code, error?.response?.data?.message || error?.message, fallbackMsg)
  const err = new Error(message)
  err.status = status
  err.errorCode = code
  throw err
}

async function get(path, params, fallbackMsg) {
  try {
    const res = await apiClient.get(`${BASE}${path}`, { params })
    return unwrap(res, fallbackMsg)
  } catch (error) {
    if (error?.errorCode || error?.message === 'Bạn không có quyền xem dữ liệu này') throw error
    withAuthError(error, fallbackMsg)
  }
}

export const adminDashboardService = {
  getConfig: () => get('/config', undefined, 'Không thể tải cấu hình dashboard.'),

  getOverview: (p = {}) =>
    get(
      '/overview',
      {
        fromDate: p.fromDate,
        toDate: p.toDate,
        comparePrevious: p.comparePrevious ?? true,
        bypassCache: p.bypassCache ?? false,
      },
      'Không thể tải tổng quan.'
    ),

  getActionQueue: (p = {}) =>
    get(
      '/action-queue',
      { bypassCache: p.bypassCache ?? false },
      'Không thể tải danh sách việc cần xử lý.'
    ),

  getRevenueTrends: (p = {}) =>
    get(
      '/revenue-trends',
      {
        fromDate: p.fromDate,
        toDate: p.toDate,
        granularity: p.granularity,
        bypassCache: p.bypassCache ?? false,
      },
      'Không thể tải xu hướng doanh thu.'
    ),

  getOperations: (p = {}) =>
    get(
      '/operations',
      {
        taxYear: p.taxYear,
        fromDate: p.fromDate,
        toDate: p.toDate,
        bypassCache: p.bypassCache ?? false,
      },
      'Không thể tải số liệu vận hành.'
    ),

  getTopPerformers: (p = {}) =>
    get(
      '/top-performers',
      {
        fromDate: p.fromDate,
        toDate: p.toDate,
        bypassCache: p.bypassCache ?? false,
      },
      'Không thể tải top chuyên gia và hoạt động.'
    ),
}
