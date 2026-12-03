import { DOCUMENT_SUFFIX_LABELS } from '@/utils/configDataTypeUtils'
import { formatDisputeReason } from '@/utils/disputeReason'

/** Cấu hình mặc định khi GET /config lỗi hoặc 403 */
export const DEFAULT_DASHBOARD_CONFIG = {
  defaultDateRangeDays: 30,
  maxDateRangeDays: 365,
  defaultTrendGranularity: 'DAY',
  enabledWidgets: ['overview', 'action_queue', 'revenue_trends', 'operations', 'top_performers'],
}

const ACTION_PATH_BY_KEY = {
  PENDING_EXPERT_APPLICATIONS: '/admin/quan-ly-chuyen-gia?tab=applications',
  PENDING_EXPERT_CERTIFICATES: '/admin/quan-ly-chuyen-gia?tab=applications',
  OPEN_DISPUTES: '/admin/quan-ly-chuyen-gia?tab=disputes',
  PENDING_WITHDRAWALS: '/admin/quy-he-thong?tab=withdrawals',
  PENDING_AI_DEPENDENT_GROUPS: '/admin/nhom-quan-he-npt',
  FLAGGED_REVIEWS: null,
}

/**
 * Map key việc tồn đọng → route web. Key lạ hoặc FLAGGED_REVIEWS → null (không bấm).
 */
export function mapActionQueuePath(key) {
  if (!key || !(key in ACTION_PATH_BY_KEY)) return null
  return ACTION_PATH_BY_KEY[key]
}

/** YYYY-MM-DD theo lịch Việt Nam (+07) của một Date */
export function toVietnamDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const y = parts.find((p) => p.type === 'year')?.value
  const m = parts.find((p) => p.type === 'month')?.value
  const d = parts.find((p) => p.type === 'day')?.value
  return `${y}-${m}-${d}`
}

/**
 * Khoảng ngày mặc định: to = hôm nay VN, from = hôm nay − days + 1.
 * Trả { fromDate, toDate } dạng YYYY-MM-DD.
 */
function pad2(n) {
  return String(n).padStart(2, '0')
}

function utcYmdFromMs(ms) {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/** 7/30/90 ngày kết thúc `today` (YYYY-MM-DD, lịch VN). */
export function quickRange(days, today) {
  const n = Math.max(1, Number(days) || 1)
  const end = today || toVietnamDateString()
  const [y, m, d] = String(end).split('-').map(Number)
  const endUtc = Date.UTC(y, m - 1, d)
  const startUtc = endUtc - (n - 1) * 86400000
  return { fromDate: utcYmdFromMs(startUtc), toDate: end }
}

export function defaultDateRange(defaultDateRangeDays = 30) {
  const days = Math.max(1, Number(defaultDateRangeDays) || 30)
  return quickRange(days, toVietnamDateString())
}

/**
 * Dựng ISO DateTimeOffset +07:00 cho API.
 * fromDate/toDate: YYYY-MM-DD
 */
export function buildDateTimeParams(fromDate, toDate) {
  return {
    fromDate: `${fromDate}T00:00:00+07:00`,
    toDate: `${toDate}T23:59:59+07:00`,
  }
}

/**
 * Kiểm tra khoảng ngày trên UI.
 * @returns {string|null} thông báo lỗi hoặc null nếu hợp lệ
 */
export function validateDateRange(fromDate, toDate, maxDateRangeDays = 365) {
  if (!fromDate || !toDate) return 'Vui lòng chọn đủ ngày bắt đầu và kết thúc.'
  if (fromDate > toDate) return 'Ngày bắt đầu không được lớn hơn ngày kết thúc.'
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  const fromMs = Date.UTC(fy, fm - 1, fd)
  const toMs = Date.UTC(ty, tm - 1, td)
  const spanDays = Math.floor((toMs - fromMs) / 86400000) + 1
  const max = Math.max(1, Number(maxDateRangeDays) || 365)
  if (spanDays > max) {
    return `Khoảng ngày không được vượt quá ${max} ngày.`
  }
  return null
}

/** ISO week year + week number theo UTC (khớp .NET ISOWeek) */
export function getIsoWeekPartsUtc(date) {
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const dayNum = tmp.getUTCDay() || 7
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum)
  const isoYear = tmp.getUTCFullYear()
  const yearStart = new Date(Date.UTC(isoYear, 0, 1))
  const week = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7)
  return { year: isoYear, week }
}

export function formatBucketLabelUtc(date, granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'MONTH') {
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}`
  }
  if (g === 'WEEK') {
    const { year, week } = getIsoWeekPartsUtc(date)
    return `${year}-W${pad2(week)}`
  }
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function parseYmdToUtcDate(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function emptyTrendPoint(periodLabel) {
  return {
    periodLabel,
    subscriptionRevenue: 0,
    platformCommissionRevenue: 0,
    totalPlatformRevenue: 0,
    consultationGmv: 0,
    refundedAmount: 0,
    bookingCount: 0,
    paidSubscriptionCount: 0,
  }
}

/**
 * Lấp mốc trống trên timeSeries theo from/to (YYYY-MM-DD) và granularity.
 * Nhãn sinh theo UTC giống BE.
 */
export function fillTimeSeries(points, fromDate, toDate, granularity = 'DAY') {
  const g = String(granularity || 'DAY').toUpperCase()
  const byLabel = new Map()
  for (const p of points || []) {
    if (p?.periodLabel) byLabel.set(p.periodLabel, { ...emptyTrendPoint(p.periodLabel), ...p })
  }

  const start = parseYmdToUtcDate(fromDate)
  const end = parseYmdToUtcDate(toDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [...byLabel.values()]
  }

  const labels = []
  const cursor = new Date(start)

  if (g === 'MONTH') {
    cursor.setUTCDate(1)
    const endMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1))
    while (cursor <= endMonth) {
      labels.push(formatBucketLabelUtc(cursor, 'MONTH'))
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }
  } else if (g === 'WEEK') {
    // Đưa về thứ Hai của tuần ISO chứa start
    const dayNum = cursor.getUTCDay() || 7
    cursor.setUTCDate(cursor.getUTCDate() - (dayNum - 1))
    const endDayNum = end.getUTCDay() || 7
    const endMonday = new Date(end)
    endMonday.setUTCDate(end.getUTCDate() - (endDayNum - 1))
    while (cursor <= endMonday) {
      labels.push(formatBucketLabelUtc(cursor, 'WEEK'))
      cursor.setUTCDate(cursor.getUTCDate() + 7)
    }
  } else {
    while (cursor <= end) {
      labels.push(formatBucketLabelUtc(cursor, 'DAY'))
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
  }

  const filled = labels.map((label) => byLabel.get(label) || emptyTrendPoint(label))
  const labelSet = new Set(labels)

  // Giữ điểm BE nằm ngoài khoảng nhãn đã sinh (thường do gom UTC lệch biên ngày)
  const extras = []
  for (const [label, point] of byLabel) {
    if (!labelSet.has(label)) extras.push(point)
  }

  if (extras.length === 0) return filled
  return [...filled, ...extras].sort((a, b) =>
    String(a.periodLabel).localeCompare(String(b.periodLabel))
  )
}

const moneyFull = new Intl.NumberFormat('vi-VN')
const moneyCompact = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
})

/** Tiền đầy đủ: 1.234.567 ₫ */
export function formatMoneyVnd(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '0 ₫'
  return `${moneyFull.format(Math.round(n))} ₫`
}

/** Tiền rút gọn cho KPI: 1,2 tr / 3,4 tỷ */
export function formatMoneyCompact(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '0 ₫'
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) {
    return `${moneyCompact.format(n / 1_000_000_000)} tỷ`
  }
  if (abs >= 1_000_000) {
    return `${moneyCompact.format(n / 1_000_000)} tr`
  }
  if (abs >= 1_000) {
    return `${moneyCompact.format(n / 1_000)} N`
  }
  return `${moneyFull.format(Math.round(n))} ₫`
}

/** % tối đa 1 chữ số thập phân, dấu phẩy vi-VN */
export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(Number(value))
}

/** HH:mm theo giờ Việt Nam từ ISO / Date */
export function formatTimeHmVietnam(isoOrDate) {
  if (!isoOrDate) return null
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate)
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)
}

/** Lấy generatedAt mới nhất từ các khối đã tải thành công */
export function latestGeneratedAt(payloads) {
  let latest = null
  for (const p of payloads || []) {
    if (!p?.generatedAt) continue
    const t = new Date(p.generatedAt).getTime()
    if (Number.isNaN(t)) continue
    if (latest === null || t > latest) latest = t
  }
  return latest === null ? null : new Date(latest).toISOString()
}

const BILLING_CYCLE_VI = { monthly: 'tháng', yearly: 'năm', quarterly: 'quý' }

/**
 * Làm sạch mô tả hoạt động BE trả về: dịch mã lý do khiếu nại, chu kỳ gói,
 * bỏ số tiền "4,238,504 VNĐ" trong mô tả quyết toán (đã có dòng số tiền riêng).
 */
export function activityDescription(activity) {
  const text = String(activity?.description || '')
  switch (activity?.activityType) {
    case 'DISPUTE_OPENED':
      return `Lý do: ${formatDisputeReason(text.replace(/^Lý do:\s*/, ''))}`
    case 'SUBSCRIPTION_PAID':
      return text.replace(/\((\w+)\)\s*$/, (m, cycle) => `(${BILLING_CYCLE_VI[cycle.toLowerCase()] || cycle})`)
    case 'SETTLEMENT_LOCKED': {
      const [name] = text.split(' — ')
      const refund = /Hoàn:\s*([\d.,]+)/.exec(text)?.[1]
      return `${name} · ${refund && Number(refund.replace(/\D/g, '')) > 0 ? 'Được hoàn thuế' : 'Nộp thêm thuế'}`
    }
    default:
      return text
  }
}

/** Thời gian tương đối tiếng Việt */
export function formatRelativeTimeVi(isoOrDate, now = new Date()) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate)
  if (Number.isNaN(d.getTime())) return ''
  const diffSec = Math.round((d.getTime() - now.getTime()) / 1000)
  const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
  const abs = Math.abs(diffSec)
  if (abs < 60) return rtf.format(diffSec, 'second')
  const mins = Math.round(diffSec / 60)
  if (Math.abs(mins) < 60) return rtf.format(mins, 'minute')
  const hours = Math.round(diffSec / 3600)
  if (Math.abs(hours) < 48) return rtf.format(hours, 'hour')
  const days = Math.round(diffSec / 86400)
  return rtf.format(days, 'day')
}

/** Số ngày inclusive giữa hai chuỗi YYYY-MM-DD (UTC). */
export function daysInclusive(fromDate, toDate) {
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  const fromMs = Date.UTC(fy, fm - 1, fd)
  const toMs = Date.UTC(ty, tm - 1, td)
  return Math.floor((toMs - fromMs) / 86400000) + 1
}

/** Kỳ liền trước, cùng độ dài, kết thúc ngày trước fromDate. */
export function previousPeriod(fromDate, toDate) {
  const days = daysInclusive(fromDate, toDate)
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const endMs = Date.UTC(fy, fm - 1, fd) - 86400000
  const startMs = endMs - (days - 1) * 86400000
  return { fromDate: utcYmdFromMs(startMs), toDate: utcYmdFromMs(endMs) }
}

/** Bắt đầu startDate, cùng độ dài kỳ chính. */
export function comparePeriodFromStart(startDate, fromDate, toDate) {
  const days = daysInclusive(fromDate, toDate)
  const start = parseYmdToUtcDate(startDate)
  const endMs = start.getTime() + (days - 1) * 86400000
  return { fromDate: startDate, toDate: utcYmdFromMs(endMs) }
}

const MSG_COMPARE_OVERLAP = 'Kỳ so sánh không được chồng lên kỳ đang xem.'
const MSG_COMPARE_AFTER = 'Kỳ so sánh phải nằm trước kỳ đang xem.'

/** @returns {string|null} */
export function validateCompareRange(compare, main) {
  if (!compare?.fromDate || !compare?.toDate || !main?.fromDate || !main?.toDate) return null
  if (compare.fromDate > main.toDate) return MSG_COMPARE_AFTER
  if (compare.toDate >= main.fromDate && compare.fromDate <= main.toDate) return MSG_COMPARE_OVERLAP
  return null
}

export function calcGrowth(current, previous) {
  if (previous === null || previous === undefined) return null
  const cur = Number(current) || 0
  const prev = Number(previous) || 0
  if (cur === 0 && prev === 0) return null
  if (prev === 0) return { kind: 'new' }
  const pct = ((cur - prev) / prev) * 100
  return { kind: 'percent', value: Math.round(pct * 10) / 10 }
}

export function resolveGranularity({ days, configDefault, manual }) {
  if (manual) return String(manual).toUpperCase()
  const d = Number(days) || 0
  if (d > 180) return 'MONTH'
  if (d > 60) return 'WEEK'
  return String(configDefault || 'DAY').toUpperCase()
}

function seriesInRange(points, fromDate, toDate, granularity) {
  const buckets = fillTimeSeries([], fromDate, toDate, granularity)
  const byLabel = new Map()
  for (const p of points || []) {
    if (p?.periodLabel) byLabel.set(p.periodLabel, { ...emptyTrendPoint(p.periodLabel), ...p })
  }
  return buckets.map((b) => byLabel.get(b.periodLabel) || b)
}

export function pairCompareSeries(mainPoints, comparePoints, mainRange, compareRange, granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  const mainSeries = seriesInRange(
    mainPoints,
    mainRange.fromDate,
    mainRange.toDate,
    g
  )
  if (!compareRange) {
    return mainSeries.map((main) => ({ main, compare: null }))
  }
  const compareSeries = seriesInRange(
    comparePoints,
    compareRange.fromDate,
    compareRange.toDate,
    g
  )
  return mainSeries.map((main, i) => ({
    main,
    compare: compareSeries[i] ?? null,
  }))
}

function pointStack(point) {
  if (!point) return 0
  return (Number(point.subscriptionRevenue) || 0) + (Number(point.platformCommissionRevenue) || 0)
}

/** Cộng dồn doanh thu (gói + hoa hồng) theo thứ tự mốc. */
export function cumulativeSeries(pairs) {
  let cum = 0
  let cmpRunning = 0
  return (pairs || []).map((pair) => {
    const daily = pointStack(pair?.main)
    cum += daily
    const hasCompare = pair?.compare != null
    const cmpDaily = hasCompare ? pointStack(pair.compare) : null
    if (hasCompare) cmpRunning += cmpDaily
    return {
      label: pair?.main?.periodLabel ?? '',
      compareLabel: hasCompare ? pair.compare.periodLabel ?? '' : null,
      daily,
      cum,
      cmpDaily,
      cmpCum: hasCompare ? cmpRunning : null,
      refund: Number(pair?.main?.refundedAmount) || 0,
    }
  })
}

const AXIS_NICE_STEPS = [1, 2, 2.5, 5, 10]

/** Mức trục tiền tròn, mức cuối ≥ max. max ≤ 0 thì [0, 1] để không chia cho 0. */
export function niceAxisTicks(max, count = 4) {
  const ticks = Math.max(2, Number(count) || 4)
  const value = Number(max) || 0
  if (value <= 0) return [0, 1]
  const segments = ticks - 1
  const rough = value / segments
  const exp = Math.floor(Math.log10(rough))
  const base = 10 ** exp
  const frac = rough / base
  let stepIndex = AXIS_NICE_STEPS.findIndex((step) => step + 1e-9 >= frac)
  if (stepIndex < 0) stepIndex = AXIS_NICE_STEPS.length - 1
  let step = AXIS_NICE_STEPS[stepIndex] * base
  if (step * segments < value) {
    stepIndex += 1
    const bumped = AXIS_NICE_STEPS[stepIndex] ?? 10
    step = bumped * (stepIndex >= AXIS_NICE_STEPS.length ? base * 10 : base)
  }
  return Array.from({ length: ticks }, (_, index) => step * index)
}

const SEVERITY_RANK = { CRITICAL: 0, WARNING: 1, NORMAL: 2 }

function sortActionItems(items) {
  return [...(items || [])]
    .filter((i) => (Number(i?.pendingCount) || 0) > 0)
    .sort((a, b) => {
      const sa = SEVERITY_RANK[a.severity] ?? 99
      const sb = SEVERITY_RANK[b.severity] ?? 99
      if (sa !== sb) return sa - sb
      return (Number(b.pendingCount) || 0) - (Number(a.pendingCount) || 0)
    })
}

export function visibleActionItems(items) {
  return sortActionItems(items)
}

export function topActionItems(items, limit = 3) {
  return sortActionItems(items).slice(0, limit)
}

export function consultationSegments(consultations) {
  const c = consultations || {}
  const total = Number(c.totalBookingsInPeriod) || 0
  const completed = Number(c.completedBookings) || 0
  const cancelled = Number(c.cancelledOrExpiredBookings) || 0
  const dispute = Number(c.underDisputeBookings) || 0
  const other = Math.max(0, total - completed - cancelled - dispute)
  return [
    { label: 'Hoàn thành', value: completed },
    { label: 'Hủy / hết hạn', value: cancelled },
    { label: 'Tranh chấp', value: dispute },
    { label: 'Khác', value: other },
  ]
}

export function revenueSourceSegments(revenue) {
  const r = revenue || {}
  return [
    { label: 'Gói dịch vụ', value: Number(r.subscriptionRevenue) || 0 },
    { label: 'Hoa hồng tư vấn', value: Number(r.platformCommissionRevenue) || 0 },
  ]
}

export function docTypeLabel(code) {
  if (!code) return ''
  const upper = String(code).toUpperCase()
  if (upper in DOCUMENT_SUFFIX_LABELS) return DOCUMENT_SUFFIX_LABELS[upper]
  return String(code)
}

/**
 * Tổng cửa sổ trượt. `lead` phần tử đầu chỉ để tính, bị cắt khỏi kết quả.
 * Cửa sổ thiếu ở đầu lấy những gì đang có (không giả số 0 ngoài mảng).
 */
export function rollingSum(values, window = 7, lead = 0) {
  const src = Array.isArray(values) ? values : []
  const w = Math.max(1, Number(window) || 7)
  const sums = src.map((_, index) => {
    const start = Math.max(0, index - w + 1)
    let sum = 0
    for (let i = start; i <= index; i += 1) sum += Number(src[i]) || 0
    return sum
  })
  const cut = Math.max(0, Number(lead) || 0)
  return sums.slice(cut)
}

function fmtCoord(n) {
  const v = Math.round((Number(n) + Number.EPSILON) * 10) / 10
  if (Object.is(v, -0)) return '0'
  return String(v)
}

function coordPair(x, y) {
  return `${fmtCoord(x)},${fmtCoord(y)}`
}

/**
 * Đường cong B-spline kiểu d3 curveBasis.
 * 1 điểm → "M", 2 điểm → "M … L", ≥ 3 điểm bắt đầu tại điểm đầu và kết thúc "L" điểm cuối.
 * Đường nằm trong bao lồi của các điểm nên không vượt quá điểm và không xuống dưới 0 nếu mọi y ≥ 0.
 */
export function basisPath(points) {
  const pts = (points || []).filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${coordPair(pts[0].x, pts[0].y)}`
  if (pts.length === 2) {
    return `M ${coordPair(pts[0].x, pts[0].y)} L ${coordPair(pts[1].x, pts[1].y)}`
  }

  const cmds = [`M ${coordPair(pts[0].x, pts[0].y)}`]
  let x0 = Number(pts[0].x)
  let y0 = Number(pts[0].y)
  let x1 = Number(pts[1].x)
  let y1 = Number(pts[1].y)
  let x2 = Number(pts[2].x)
  let y2 = Number(pts[2].y)

  const curve = (ax, ay, bx, by, cx, cy) => {
    cmds.push(`C ${coordPair(ax, ay)} ${coordPair(bx, by)} ${coordPair(cx, cy)}`)
  }

  curve(
    (2 * x0 + x1) / 3,
    (2 * y0 + y1) / 3,
    (x0 + 2 * x1) / 3,
    (y0 + 2 * y1) / 3,
    (x0 + 4 * x1 + x2) / 6,
    (y0 + 4 * y1 + y2) / 6
  )

  for (let i = 3; i < pts.length; i += 1) {
    const x = Number(pts[i].x)
    const y = Number(pts[i].y)
    curve(
      (2 * x1 + x2) / 3,
      (2 * y1 + y2) / 3,
      (x1 + 2 * x2) / 3,
      (y1 + 2 * y2) / 3,
      (x1 + 4 * x2 + x) / 6,
      (y1 + 4 * y2 + y) / 6
    )
    x1 = x2
    y1 = y2
    x2 = x
    y2 = y
  }

  curve(
    (2 * x1 + x2) / 3,
    (2 * y1 + y2) / 3,
    (x1 + 2 * x2) / 3,
    (y1 + 2 * y2) / 3,
    (x1 + 4 * x2 + x2) / 6,
    (y1 + 4 * y2 + y2) / 6
  )
  cmds.push(`L ${coordPair(x2, y2)}`)
  return cmds.join(' ')
}

/**
 * Độ cao thật của đường basisPath tại điểm thứ i (x đều nhau): đầu/cuối đi qua đúng điểm,
 * điểm giữa nằm ở (y[i-1] + 4·y[i] + y[i+1]) / 6. Dùng để đặt chấm lên đúng đường cong.
 */
export function basisKnotY(ys, i) {
  const list = ys || []
  if (i <= 0 || i >= list.length - 1) return list[i]
  return (list[i - 1] + 4 * list[i] + list[i + 1]) / 6
}

function pointRevenue(point) {
  const parts = (Number(point?.subscriptionRevenue) || 0) + (Number(point?.platformCommissionRevenue) || 0)
  if (parts !== 0) return parts
  if (point?.daily != null && point.subscriptionRevenue == null && point.platformCommissionRevenue == null) {
    return Number(point.daily) || 0
  }
  return Number(point?.totalPlatformRevenue) || 0
}

/** Nhận xét từ chuỗi NGÀY trong khoảng chọn. avg = 0 khi không có ngày nào có thu. */
export function revenueInsights(dailyPoints) {
  const points = Array.isArray(dailyPoints) ? dailyPoints : []
  let peakLabel = ''
  let peakValue = 0
  let activeDays = 0
  let refundTotal = 0
  let refundDays = 0
  let sum = 0
  for (const point of points) {
    const revenue = pointRevenue(point)
    const refund = Number(point?.refundedAmount ?? point?.refund) || 0
    sum += revenue
    if (revenue > 0) activeDays += 1
    if (revenue > peakValue) {
      peakValue = revenue
      peakLabel = point?.periodLabel || point?.label || ''
    }
    refundTotal += refund
    if (refund > 0) refundDays += 1
  }
  return {
    peakLabel,
    peakValue,
    activeDays,
    totalDays: points.length,
    avgPerActiveDay: activeDays === 0 ? 0 : sum / activeDays,
    refundTotal,
    refundDays,
  }
}

/** Trung bình kỳ trước trên mỗi `perDays` ngày. Chia cho 0 → 0. */
export function previousAverage(compareTotal, compareDays, perDays) {
  const total = Number(compareTotal) || 0
  const days = Number(compareDays) || 0
  const per = Number(perDays) || 0
  if (days === 0 || per === 0) return 0
  return (total / days) * per
}
