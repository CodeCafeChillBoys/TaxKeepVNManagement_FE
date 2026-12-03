import { describe, it, expect } from 'vitest'
import {
  fillTimeSeries,
  mapActionQueuePath,
  buildDateTimeParams,
  validateDateRange,
  formatMoneyCompact,
  getIsoWeekPartsUtc,
  daysInclusive,
  previousPeriod,
  comparePeriodFromStart,
  validateCompareRange,
  calcGrowth,
  resolveGranularity,
  pairCompareSeries,
  cumulativeSeries,
  niceAxisTicks,
  topActionItems,
  visibleActionItems,
  consultationSegments,
  revenueSourceSegments,
  docTypeLabel,
  rollingSum,
  basisPath,
  basisKnotY,
  activityDescription,
  revenueInsights,
  previousAverage,
  quickRange,
} from './adminDashboardUtils'

describe('fillTimeSeries', () => {
  it('DAY: khoảng 3 ngày, dữ liệu 1 ngày → 3 điểm, 2 điểm = 0', () => {
    const filled = fillTimeSeries(
      [{ periodLabel: '2026-11-02', subscriptionRevenue: 100, platformCommissionRevenue: 50 }],
      '2026-11-01',
      '2026-11-03',
      'DAY'
    )
    expect(filled).toHaveLength(3)
    expect(filled.map((p) => p.periodLabel)).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
    ])
    expect(filled[0].subscriptionRevenue).toBe(0)
    expect(filled[1].subscriptionRevenue).toBe(100)
    expect(filled[2].platformCommissionRevenue).toBe(0)
  })

  it('WEEK: qua năm ISO 2026-W53 / 2027-W01', () => {
    // 2026-12-28 là Thứ Hai tuần ISO cuối 2026 (W53)
    const mon = new Date(Date.UTC(2026, 11, 28))
    const { year: y1, week: w1 } = getIsoWeekPartsUtc(mon)
    expect(`${y1}-W${String(w1).padStart(2, '0')}`).toBe('2026-W53')

    const nextMon = new Date(Date.UTC(2027, 0, 4))
    const { year: y2, week: w2 } = getIsoWeekPartsUtc(nextMon)
    expect(`${y2}-W${String(w2).padStart(2, '0')}`).toBe('2027-W01')

    const filled = fillTimeSeries(
      [{ periodLabel: '2026-W53', subscriptionRevenue: 10 }],
      '2026-12-28',
      '2027-01-10',
      'WEEK'
    )
    expect(filled.map((p) => p.periodLabel)).toEqual(['2026-W53', '2027-W01'])
    expect(filled[0].subscriptionRevenue).toBe(10)
    expect(filled[1].subscriptionRevenue).toBe(0)
  })

  it('MONTH: lấp đủ các tháng trong khoảng', () => {
    const filled = fillTimeSeries(
      [{ periodLabel: '2026-11', subscriptionRevenue: 5 }],
      '2026-10-15',
      '2026-12-02',
      'MONTH'
    )
    expect(filled.map((p) => p.periodLabel)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(filled[1].subscriptionRevenue).toBe(5)
    expect(filled[0].subscriptionRevenue).toBe(0)
  })

  it('DAY: giữ điểm BE nằm ngoài khoảng (nhãn UTC trước fromDate)', () => {
    const filled = fillTimeSeries(
      [
        { periodLabel: '2026-10-31', subscriptionRevenue: 9 },
        { periodLabel: '2026-11-02', subscriptionRevenue: 100 },
      ],
      '2026-11-01',
      '2026-11-03',
      'DAY'
    )
    expect(filled.map((p) => p.periodLabel)).toEqual([
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
    ])
    expect(filled[0].subscriptionRevenue).toBe(9)
    expect(filled[1].subscriptionRevenue).toBe(0)
    expect(filled[2].subscriptionRevenue).toBe(100)
  })
})

describe('mapActionQueuePath', () => {
  it('map 6 key đã biết và key lạ → null', () => {
    expect(mapActionQueuePath('PENDING_EXPERT_APPLICATIONS')).toBe(
      '/admin/quan-ly-chuyen-gia?tab=applications'
    )
    expect(mapActionQueuePath('PENDING_EXPERT_CERTIFICATES')).toBe(
      '/admin/quan-ly-chuyen-gia?tab=applications'
    )
    expect(mapActionQueuePath('OPEN_DISPUTES')).toBe('/admin/quan-ly-chuyen-gia?tab=disputes')
    expect(mapActionQueuePath('PENDING_WITHDRAWALS')).toBe('/admin/quy-he-thong?tab=withdrawals')
    expect(mapActionQueuePath('PENDING_AI_DEPENDENT_GROUPS')).toBe('/admin/nhom-quan-he-npt')
    expect(mapActionQueuePath('FLAGGED_REVIEWS')).toBeNull()
    expect(mapActionQueuePath('SOMETHING_ELSE')).toBeNull()
    expect(mapActionQueuePath(undefined)).toBeNull()
  })
})

describe('buildDateTimeParams + validateDateRange', () => {
  it('dựng from/to có +07:00', () => {
    expect(buildDateTimeParams('2026-11-01', '2026-11-30')).toEqual({
      fromDate: '2026-11-01T00:00:00+07:00',
      toDate: '2026-11-30T23:59:59+07:00',
    })
  })

  it('chặn khoảng vượt maxDateRangeDays', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31', 30)).toMatch(/vượt quá 30/)
    expect(validateDateRange('2026-11-10', '2026-11-01', 365)).toMatch(/không được lớn hơn/)
    expect(validateDateRange('2026-11-01', '2026-11-10', 365)).toBeNull()
  })
})

describe('formatMoneyCompact', () => {
  it('rút gọn triệu / tỷ', () => {
    expect(formatMoneyCompact(1_200_000)).toMatch(/1[,.]2\s*tr/)
    expect(formatMoneyCompact(3_400_000_000)).toMatch(/3[,.]4\s*tỷ/)
    expect(formatMoneyCompact(500)).toContain('₫')
  })
})

describe('kỳ so sánh', () => {
  it('daysInclusive tính cả hai đầu', () => {
    expect(daysInclusive('2026-11-01', '2026-11-30')).toBe(30)
    expect(daysInclusive('2026-12-02', '2026-12-02')).toBe(1)
  })
  it('previousPeriod cùng độ dài, liền trước', () => {
    expect(previousPeriod('2026-11-01', '2026-11-30')).toEqual({ fromDate: '2026-10-02', toDate: '2026-10-31' })
  })
  it('comparePeriodFromStart khóa độ dài bằng kỳ chính', () => {
    expect(comparePeriodFromStart('2026-09-01', '2026-11-01', '2026-11-30')).toEqual({ fromDate: '2026-09-01', toDate: '2026-09-30' })
  })
  it('validateCompareRange chặn chồng hoặc nằm sau kỳ chính', () => {
    const main = { fromDate: '2026-11-01', toDate: '2026-11-30' }
    expect(validateCompareRange({ fromDate: '2026-10-02', toDate: '2026-10-31' }, main)).toBeNull()
    expect(validateCompareRange({ fromDate: '2026-10-15', toDate: '2026-11-13' }, main)).toBe('Kỳ so sánh không được chồng lên kỳ đang xem.')
    expect(validateCompareRange({ fromDate: '2026-12-01', toDate: '2026-12-30' }, main)).toBe('Kỳ so sánh phải nằm trước kỳ đang xem.')
  })
})

describe('calcGrowth', () => {
  it('tính %, "mới" khi kỳ trước = 0, null khi cả hai = 0', () => {
    expect(calcGrowth(150, 100)).toEqual({ kind: 'percent', value: 50 })
    expect(calcGrowth(50, 100)).toEqual({ kind: 'percent', value: -50 })
    expect(calcGrowth(10, 0)).toEqual({ kind: 'new' })
    expect(calcGrowth(0, 0)).toBeNull()
    expect(calcGrowth(5, null)).toBeNull()
  })
})

describe('resolveGranularity', () => {
  it('≤60 ngày theo config, 61–180 WEEK, >180 MONTH', () => {
    expect(resolveGranularity({ days: 60, configDefault: 'DAY' })).toBe('DAY')
    expect(resolveGranularity({ days: 61, configDefault: 'DAY' })).toBe('WEEK')
    expect(resolveGranularity({ days: 181, configDefault: 'DAY' })).toBe('MONTH')
  })
  it('giữ lựa chọn tay của admin', () => {
    expect(resolveGranularity({ days: 200, configDefault: 'DAY', manual: 'DAY' })).toBe('DAY')
  })
})

describe('pairCompareSeries', () => {
  const main = [{ periodLabel: '2026-10-31', subscriptionRevenue: 9 }, { periodLabel: '2026-11-01', subscriptionRevenue: 1 }]
  const cmp = [{ periodLabel: '2026-10-01', subscriptionRevenue: 5 }]
  it('bỏ mốc ngoài khoảng, số mốc theo kỳ chính, thiếu thì compare = null', () => {
    const pairs = pairCompareSeries(main, cmp,
      { fromDate: '2026-11-01', toDate: '2026-11-02' },
      { fromDate: '2026-10-01', toDate: '2026-10-02' }, 'DAY')
    expect(pairs.map((p) => p.main.periodLabel)).toEqual(['2026-11-01', '2026-11-02'])
    expect(pairs[0].compare.subscriptionRevenue).toBe(5)
    expect(pairs[1].compare.periodLabel).toBe('2026-10-02')
  })
  it('kỳ so sánh không có dữ liệu → compare là mốc 0, không phải undefined', () => {
    const pairs = pairCompareSeries([], [], { fromDate: '2026-11-01', toDate: '2026-11-01' }, { fromDate: '2026-10-31', toDate: '2026-10-31' }, 'DAY')
    expect(pairs[0].compare.subscriptionRevenue).toBe(0)
  })
  it('compareRange null → compare luôn null', () => {
    const pairs = pairCompareSeries([], [], { fromDate: '2026-11-01', toDate: '2026-11-01' }, null, 'DAY')
    expect(pairs[0].compare).toBeNull()
  })
})

describe('cumulativeSeries', () => {
  it('[100, 0, 50] cộng dồn [100, 100, 150]; compare null → cmpCum null', () => {
    const point = (label, sub, compare) => ({
      main: { periodLabel: label, subscriptionRevenue: sub, platformCommissionRevenue: 0, refundedAmount: 0 },
      compare,
    })
    const series = cumulativeSeries([
      point('2026-11-01', 100, null),
      point('2026-11-02', 0, null),
      point('2026-11-03', 50, null),
    ])
    expect(series.map((item) => item.cum)).toEqual([100, 100, 150])
    expect(series.map((item) => item.cmpCum)).toEqual([null, null, null])
    expect(series[2].daily).toBe(50)
  })
})

describe('niceAxisTicks', () => {
  it('2.417.000 làm tròn lên bước triệu, mức cuối ≥ max', () => {
    const ticks = niceAxisTicks(2_417_000)
    expect(ticks[0]).toBe(0)
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(2_417_000)
    expect(ticks).toEqual([0, 1_000_000, 2_000_000, 3_000_000])
  })
  it('max 0 không chia cho 0', () => {
    const ticks = niceAxisTicks(0)
    expect(ticks[0]).toBe(0)
    expect(ticks[ticks.length - 1]).toBeGreaterThan(0)
  })
})

describe('việc cần xử lý', () => {
  const items = [
    { key: 'A', severity: 'NORMAL', pendingCount: 9 },
    { key: 'B', severity: 'CRITICAL', pendingCount: 1 },
    { key: 'C', severity: 'WARNING', pendingCount: 3 },
    { key: 'D', severity: 'WARNING', pendingCount: 5 },
    { key: 'E', severity: 'CRITICAL', pendingCount: 0 },
  ]
  it('ẩn mục 0, xếp CRITICAL > WARNING > NORMAL rồi pendingCount giảm', () => {
    expect(visibleActionItems(items).map((i) => i.key)).toEqual(['B', 'D', 'C', 'A'])
    expect(topActionItems(items).map((i) => i.key)).toEqual(['B', 'D', 'C'])
  })
})

describe('phân đoạn donut', () => {
  it('trạng thái ca: Khác = tổng − 3 số, không âm', () => {
    expect(consultationSegments({ totalBookingsInPeriod: 10, completedBookings: 5, cancelledOrExpiredBookings: 2, underDisputeBookings: 1 }))
      .toEqual([
        { label: 'Hoàn thành', value: 5 }, { label: 'Hủy / hết hạn', value: 2 },
        { label: 'Tranh chấp', value: 1 }, { label: 'Khác', value: 2 },
      ])
    expect(consultationSegments({ totalBookingsInPeriod: 1, completedBookings: 3 })[3].value).toBe(0)
  })
  it('nguồn doanh thu', () => {
    expect(revenueSourceSegments({ subscriptionRevenue: 7, platformCommissionRevenue: 3 }))
      .toEqual([{ label: 'Gói dịch vụ', value: 7 }, { label: 'Hoa hồng tư vấn', value: 3 }])
  })
  it('docTypeLabel: có thì tên Việt, không có thì giữ mã', () => {
    expect(docTypeLabel('MEDICAL_RECEIPT')).toBe('Biên lai viện phí khám chữa bệnh')
    expect(docTypeLabel('XYZ')).toBe('XYZ')
  })
})

describe('rollingSum', () => {
  it('cửa sổ 3 và cắt lead', () => {
    expect(rollingSum([0, 0, 5, 0, 3], 3)).toEqual([0, 0, 5, 5, 8])
    expect(rollingSum([1, 1, 0, 2], 3, 2)).toEqual([2, 3])
  })
})

describe('basisPath', () => {
  it('1 điểm là M, 2 điểm là M L, từ 3 điểm bắt đầu tại điểm đầu và kết thúc L điểm cuối', () => {
    expect(basisPath([{ x: 4, y: 8 }])).toMatch(/^M /)
    expect(basisPath([{ x: 0, y: 1 }, { x: 10, y: 2 }])).toMatch(/^M .+ L /)
    const path = basisPath([
      { x: 0, y: 0 },
      { x: 10, y: 5 },
      { x: 20, y: 0 },
    ])
    expect(path.startsWith('M 0,0')).toBe(true)
    expect(path.endsWith('L 20,0')).toBe(true)
  })
})

describe('basisKnotY', () => {
  it('đầu/cuối giữ nguyên, điểm giữa = (trước + 4·giữa + sau) / 6', () => {
    const ys = [0, 60, 0, 30]
    expect(basisKnotY(ys, 0)).toBe(0)
    expect(basisKnotY(ys, 1)).toBe(40)
    expect(basisKnotY(ys, 2)).toBe(15)
    expect(basisKnotY(ys, 3)).toBe(30)
  })
})

describe('revenueInsights', () => {
  it('chuỗi không có ngày doanh thu: avg = 0, không chia cho 0', () => {
    expect(revenueInsights([
      { periodLabel: '2026-12-01', subscriptionRevenue: 0, platformCommissionRevenue: 0, refundedAmount: 0 },
      { periodLabel: '2026-12-02', subscriptionRevenue: 0, platformCommissionRevenue: 0, refundedAmount: 0 },
    ])).toEqual({
      peakLabel: '',
      peakValue: 0,
      activeDays: 0,
      totalDays: 2,
      avgPerActiveDay: 0,
      refundTotal: 0,
      refundDays: 0,
    })
  })

  it('lấy ngày cao nhất, số ngày có thu và số lần hoàn', () => {
    const result = revenueInsights([
      { periodLabel: '2026-12-01', subscriptionRevenue: 100, platformCommissionRevenue: 0, refundedAmount: 0 },
      { periodLabel: '2026-12-02', subscriptionRevenue: 0, platformCommissionRevenue: 0, refundedAmount: 40 },
      { periodLabel: '2026-12-03', subscriptionRevenue: 80, platformCommissionRevenue: 40, refundedAmount: 10 },
    ])
    expect(result.peakLabel).toBe('2026-12-03')
    expect(result.peakValue).toBe(120)
    expect(result.activeDays).toBe(2)
    expect(result.avgPerActiveDay).toBe(110)
    expect(result.refundTotal).toBe(50)
    expect(result.refundDays).toBe(2)
  })
})

describe('previousAverage', () => {
  it('nhân theo số ngày mỗi mốc, chia 0 thì 0', () => {
    expect(previousAverage(700, 7, 7)).toBe(700)
    expect(previousAverage(300, 3, 1)).toBe(100)
    expect(previousAverage(100, 0, 7)).toBe(0)
    expect(previousAverage(100, 10, 0)).toBe(0)
  })
})

describe('quickRange', () => {
  it('7/30/90 ngày kết thúc hôm nay theo lịch truyền vào', () => {
    expect(quickRange(7, '2026-12-03')).toEqual({ fromDate: '2026-11-27', toDate: '2026-12-03' })
    expect(quickRange(30, '2026-12-03')).toEqual({ fromDate: '2026-11-04', toDate: '2026-12-03' })
    const span = quickRange(90, '2026-12-03')
    expect(span.toDate).toBe('2026-12-03')
    expect(daysInclusive(span.fromDate, span.toDate)).toBe(90)
  })
})

describe('activityDescription', () => {
  it('dịch lý do khiếu nại, chu kỳ gói, bỏ số tiền trong mô tả quyết toán', () => {
    expect(activityDescription({ activityType: 'DISPUTE_OPENED', description: 'Lý do: EARLY_DISCONNECT' }))
      .toBe('Lý do: Chuyên gia rời phòng sớm / không đủ thời lượng')
    expect(activityDescription({ activityType: 'SUBSCRIPTION_PAID', description: 'An thanh toán gói (yearly)' }))
      .toBe('An thanh toán gói (năm)')
    expect(activityDescription({ activityType: 'SETTLEMENT_LOCKED', description: 'Lê Văn Quang — Hoàn: 4,238,504 VNĐ / Nộp thêm: 0 VNĐ' }))
      .toBe('Lê Văn Quang · Được hoàn thuế')
    expect(activityDescription({ activityType: 'SETTLEMENT_LOCKED', description: 'B — Hoàn: 0 VNĐ / Nộp thêm: 120,000 VNĐ' }))
      .toBe('B · Nộp thêm thuế')
  })
})
