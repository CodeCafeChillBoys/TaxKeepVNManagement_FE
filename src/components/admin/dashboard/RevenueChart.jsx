import { useEffect, useId, useMemo, useState } from 'react'
import {
  basisKnotY,
  basisPath,
  calcGrowth,
  daysInclusive,
  fillTimeSeries,
  formatBucketLabelUtc,
  formatMoneyCompact,
  formatMoneyVnd,
  formatPercent,
  niceAxisTicks,
  previousAverage,
  revenueInsights,
  rollingSum,
  toVietnamDateString,
} from '@/utils/adminDashboardUtils'
import { GrowthText } from '@/components/admin/dashboard/GrowthText'
import { WidgetState } from '@/components/admin/dashboard/WidgetState'

const LINE = '#B67B37'
const COMPARE = '#A8A29E'
const PAD = { l: 58, r: 16, t: 28, b: 44 }
const FALLBACK_WIDTH = 720
const MODES = [
  { id: 'DAY', label: '7 ngày gần nhất' },
  { id: 'WEEK', label: 'Theo tuần' },
  { id: 'MONTH', label: 'Theo tháng' },
]

function stackPoint(point) {
  const parts = (Number(point?.subscriptionRevenue) || 0) + (Number(point?.platformCommissionRevenue) || 0)
  if (parts !== 0) return parts
  return Number(point?.totalPlatformRevenue) || 0
}

function parseYmdToUtcDate(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function shortAxisLabel(periodLabel, granularity) {
  const label = String(periodLabel || '')
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK') {
    const week = label.match(/W(\d{1,2})$/)
    return week ? `Tuần ${Number(week[1])}` : label
  }
  if (g === 'MONTH') {
    const month = label.match(/^(\d{4})-(\d{2})$/)
    return month ? `${month[2]}/${month[1]}` : label
  }
  const day = label.match(/^\d{4}-(\d{2})-(\d{2})$/)
  return day ? `${day[2]}/${day[1]}` : label
}

function weekdayVi(ymd) {
  const match = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12))
  const name = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'UTC' }).format(date)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

function tooltipTitle(label, granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK') {
    const week = String(label).match(/^(\d{4})-W(\d{1,2})$/)
    return week ? `Tuần ${Number(week[2])}/${week[1]}` : label
  }
  if (g === 'MONTH') return shortAxisLabel(label, g)
  const day = String(label).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!day) return label
  return `${weekdayVi(label)}, ${day[3]}/${day[2]}/${day[1]}`
}

function shortRange(range) {
  if (!range?.fromDate || !range?.toDate) return ''
  const [, m1, d1] = String(range.fromDate).split('-')
  const [, m2, d2] = String(range.toDate).split('-')
  return `${d1}/${m1} – ${d2}/${m2}`
}

function dayShort(label) {
  const match = String(label).match(/^\d{4}-(\d{2})-(\d{2})$/)
  return match ? `${match[2]}/${match[1]}` : '—'
}

function useElementWidth() {
  const [el, setEl] = useState(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [el])
  return [setEl, width]
}

function sparseIndexes(length, todayIndex, maxLabels) {
  if (length <= 1) return [0]
  const target = Math.max(2, Math.min(maxLabels, length))
  const step = Math.max(1, Math.ceil((length - 1) / (target - 1)))
  const indexes = new Set([0, length - 1])
  for (let index = step; index < length - 1; index += step) indexes.add(index)
  if (todayIndex >= 0) indexes.add(todayIndex)
  let list = [...indexes].sort((a, b) => a - b)
  if (list.length > maxLabels) {
    const keep = new Set([0, length - 1])
    if (todayIndex >= 0) keep.add(todayIndex)
    const middle = list.filter((index) => !keep.has(index))
    const room = Math.max(0, maxLabels - keep.size)
    const picked = []
    for (let i = 0; i < room; i += 1) {
      const at = middle.length <= 1 ? 0 : Math.round((i * (middle.length - 1)) / (room - 1))
      picked.push(middle[at])
    }
    list = [...keep, ...picked].sort((a, b) => a - b)
  }
  return list
}

function buildPlotted({ dailyPoints, bucketPoints, granularity, range, leadFrom }) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (!range?.fromDate || !range?.toDate || range.fromDate > range.toDate) return []
  if (g !== 'DAY') {
    return fillTimeSeries(bucketPoints, range.fromDate, range.toDate, g).map((point) => ({
      label: point.periodLabel,
      value: stackPoint(point),
      daily: stackPoint(point),
      refund: Number(point.refundedAmount) || 0,
    }))
  }
  const start = leadFrom && leadFrom <= range.fromDate ? leadFrom : range.fromDate
  const filled = fillTimeSeries(dailyPoints, start, range.toDate, 'DAY').filter(
    (point) => point.periodLabel >= start && point.periodLabel <= range.toDate
  )
  const lead = Math.max(0, daysInclusive(start, range.fromDate) - 1)
  const rolled = rollingSum(filled.map(stackPoint), 7, lead)
  return filled.slice(lead).map((point, index) => ({
    label: point.periodLabel,
    value: rolled[index] ?? 0,
    daily: stackPoint(point),
    refund: Number(point.refundedAmount) || 0,
  }))
}

function referenceAverage(granularity, compareRange, compareTotal) {
  if (!compareRange?.fromDate || compareTotal == null || !Number.isFinite(Number(compareTotal))) return null
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK' || g === 'MONTH') {
    const count = fillTimeSeries([], compareRange.fromDate, compareRange.toDate, g).length
    return previousAverage(compareTotal, count, 1)
  }
  return previousAverage(compareTotal, daysInclusive(compareRange.fromDate, compareRange.toDate), 7)
}

function referenceCaption(granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK') return 'TB mỗi tuần kỳ trước'
  if (g === 'MONTH') return 'TB mỗi tháng kỳ trước'
  return 'TB 7 ngày kỳ trước'
}

function seriesCaption(granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK') return 'Doanh thu theo tuần'
  if (g === 'MONTH') return 'Doanh thu theo tháng'
  return 'Doanh thu 7 ngày gần nhất (tính cho từng ngày)'
}

function valueCaption(granularity) {
  const g = String(granularity || 'DAY').toUpperCase()
  if (g === 'WEEK') return 'Trong tuần'
  if (g === 'MONTH') return 'Trong tháng'
  return '7 ngày gần nhất'
}

export function RevenueChart({
  dailyPoints = [],
  bucketPoints = [],
  leadFrom,
  granularity = 'DAY',
  onGranularity,
  range,
  compareRange = null,
  compareTotal = null,
  periodRevenue = null,
  previousRevenue = null,
  status = 'success',
  error = null,
  onRetry,
  insightsReady = true,
  insightsError = null,
  onRetryInsights,
}) {
  const [hover, setHover] = useState(null)
  const [boxRef, measured] = useElementWidth()
  const gradientId = useId().replace(/:/g, '')
  const g = String(granularity || 'DAY').toUpperCase()
  const isDay = g === 'DAY'

  const series = useMemo(
    () => buildPlotted({ dailyPoints, bucketPoints, granularity: g, range, leadFrom }),
    [dailyPoints, bucketPoints, g, range, leadFrom]
  )
  const insights = useMemo(() => {
    if (!range?.fromDate || !range?.toDate) return revenueInsights([])
    const days = fillTimeSeries(dailyPoints, range.fromDate, range.toDate, 'DAY').filter(
      (point) => point.periodLabel >= range.fromDate && point.periodLabel <= range.toDate
    )
    return revenueInsights(days)
  }, [dailyPoints, range])

  const hasRevenue = series.some((point) => point.value > 0 || point.daily > 0)
  const avg = referenceAverage(g, compareRange, compareTotal)
  const hasCompare = avg != null
  const width = measured || FALLBACK_WIDTH
  const height = width < 520 ? 220 : 300

  const todayBucketLabel = useMemo(
    () => formatBucketLabelUtc(parseYmdToUtcDate(toVietnamDateString()), g),
    [g]
  )

  const plot = useMemo(() => {
    const peakValue = series.reduce((max, point) => Math.max(max, point.value, hasCompare ? avg : 0), 0)
    const ticks = niceAxisTicks(peakValue)
    const axisMax = ticks[ticks.length - 1] || 1
    const plotW = Math.max(1, width - PAD.l - PAD.r)
    const plotH = Math.max(1, height - PAD.t - PAD.b)
    const xAt = (index) => (series.length <= 1 ? PAD.l + plotW / 2 : PAD.l + (index / (series.length - 1)) * plotW)
    const yAt = (value) => PAD.t + plotH * (1 - Math.max(0, value) / axisMax)
    const raw = series.map((point, index) => ({ ...point, x: xAt(index), y: yAt(point.value) }))
    // cy = độ cao thật của đường cong tại điểm đó, để chấm/nhãn nằm đúng trên đường
    const ys = raw.map((point) => point.y)
    const main = raw.map((point, index) => ({ ...point, cy: basisKnotY(ys, index) }))
    const baseline = PAD.t + plotH
    const line = basisPath(main.map((point) => ({ x: point.x, y: point.y })))
    const area = main.length
      ? `${line} L${main[main.length - 1].x.toFixed(1)},${baseline.toFixed(1)} L${main[0].x.toFixed(1)},${baseline.toFixed(1)} Z`
      : ''
    let peakIndex = 0
    series.forEach((point, index) => {
      if (point.value > series[peakIndex].value) peakIndex = index
    })
    return { ticks, plotW, baseline, main, line, area, yAt, peakIndex }
  }, [series, width, height, hasCompare, avg])

  const subscription = Number(periodRevenue?.subscriptionRevenue) || 0
  const commission = Number(periodRevenue?.platformCommissionRevenue) || 0
  const periodTotal = periodRevenue
    ? Number(periodRevenue.totalPlatformRevenue) || subscription + commission
    : null
  const growth = previousRevenue && periodTotal != null
    ? calcGrowth(periodTotal, previousRevenue.totalPlatformRevenue)
    : null
  const subline = periodRevenue
    ? [
        `Gói dịch vụ ${formatMoneyVnd(subscription)}`,
        `Hoa hồng ${formatMoneyVnd(commission)}`,
        previousRevenue ? `kỳ trước ${formatMoneyVnd(previousRevenue.totalPlatformRevenue)}` : null,
      ].filter(Boolean).join(' · ')
    : ''

  const todayIndex = series.findIndex((point) => point.label === todayBucketLabel)
  const labelIndexes = sparseIndexes(series.length, todayIndex, width < 520 ? 5 : 6)
  const active = hover != null ? plot.main[hover] : null
  const last = plot.main[plot.main.length - 1]
  const peak = plot.main[plot.peakIndex]

  const handlePointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    if (series.length <= 1) {
      setHover(0)
      return
    }
    const ratio = (x - PAD.l) / plot.plotW
    setHover(Math.min(series.length - 1, Math.max(0, Math.round(ratio * (series.length - 1)))))
  }

  const TOOLTIP_W = 230
  const tooltipLeft = active
    ? active.x > width / 2
      ? Math.max(8, active.x - TOOLTIP_W - 12)
      : Math.min(width - TOOLTIP_W - 8, active.x + 12)
    : 0

  const insightCells = [
    { label: 'Ngày cao nhất', value: insights.peakLabel ? `${dayShort(insights.peakLabel)} · ${formatMoneyVnd(insights.peakValue)}` : '—' },
    { label: 'Ngày có giao dịch', value: `${insights.activeDays} / ${insights.totalDays} ngày` },
    { label: 'TB mỗi ngày có thu', value: formatMoneyVnd(insights.avgPerActiveDay) },
  ]
  if (insights.refundTotal > 0) {
    insightCells.push({
      label: 'Đã hoàn trong kỳ',
      value: `${formatMoneyVnd(insights.refundTotal)} · ${insights.refundDays} lần`,
      tone: 'bad',
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-[13px]" style={{ color: '#6B5654' }}>
            Doanh thu sàn{shortRange(range) ? ` · ${shortRange(range)}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[36px] font-bold leading-none tabular-nums" style={{ color: '#6D1619' }}>
              {periodTotal == null ? '—' : formatMoneyVnd(periodTotal)}
            </span>
            <GrowthText growth={growth} className="text-sm" />
          </div>
          <p className="mt-1 text-[13px]" style={{ color: '#6B5654' }}>{subline}</p>
        </div>
        <div className="inline-flex shrink-0 rounded-[10px] border p-0.5" style={{ borderColor: '#EFE3E1' }}>
          {MODES.map((mode) => {
            const on = g === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onGranularity?.(mode.id)}
                className="rounded-[8px] px-3 py-1.5 text-xs font-semibold"
                style={{ background: on ? '#6D1619' : 'transparent', color: on ? '#fff' : '#6B5654' }}
              >
                {mode.label}
              </button>
            )
          })}
        </div>
      </div>

      <WidgetState status={status} error={error} onRetry={onRetry} minHeight="min-h-[220px]">
      {!series.length || !hasRevenue ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-center" style={{ borderColor: '#EFE3E1' }}>
          <span className="material-symbols-outlined text-[28px]" style={{ color: '#7A6563' }}>show_chart</span>
          <p className="text-sm" style={{ color: '#6B5654' }}>Chưa có doanh thu trong khoảng này</p>
        </div>
      ) : (
        <>
          <div ref={boxRef} className="relative w-full" style={{ height }}>
            <svg
              width={width}
              height={height}
              className="block select-none overflow-visible"
              role="img"
              aria-label={`Doanh thu ${formatMoneyVnd(periodTotal)}`}
              onPointerMove={handlePointer}
              onPointerDown={handlePointer}
              onPointerLeave={() => setHover(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={LINE} stopOpacity="0.26" />
                  <stop offset="70%" stopColor={LINE} stopOpacity="0.06" />
                  <stop offset="100%" stopColor={LINE} stopOpacity="0" />
                </linearGradient>
              </defs>

              {plot.ticks.map((tick) => {
                const y = plot.yAt(tick)
                const bottom = tick === 0
                return (
                  <g key={tick}>
                    <line
                      x1={PAD.l}
                      x2={width - PAD.r}
                      y1={y}
                      y2={y}
                      stroke={bottom ? '#D9CAC6' : '#EFE7E4'}
                      strokeWidth={bottom ? 1.25 : 1}
                    />
                    <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="12" fill="#7A6563">
                      {tick === 0 ? '0' : formatMoneyCompact(tick)}
                    </text>
                  </g>
                )
              })}

              {hasCompare && (
                <line
                  x1={PAD.l}
                  x2={width - PAD.r}
                  y1={plot.yAt(avg)}
                  y2={plot.yAt(avg)}
                  stroke={COMPARE}
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                />
              )}

              {todayIndex >= 0 && (
                <line
                  x1={plot.main[todayIndex].x}
                  x2={plot.main[todayIndex].x}
                  y1={PAD.t}
                  y2={plot.baseline}
                  stroke="#6D1619"
                  strokeOpacity="0.3"
                  strokeDasharray="3 4"
                />
              )}

              <path d={plot.area} fill={`url(#${gradientId})`} />
              <path d={plot.line} fill="none" stroke={LINE} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />

              {isDay && plot.main.map((point) => (
                point.daily > 0 ? (
                  <line
                    key={`tick-${point.label}`}
                    x1={point.x}
                    x2={point.x}
                    y1={plot.baseline + 4}
                    y2={plot.baseline + 12}
                    stroke={LINE}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                ) : null
              ))}
              {isDay && plot.main.map((point) => (
                point.refund > 0 ? (
                  <circle key={`refund-${point.label}`} cx={point.x} cy={plot.baseline + 18} r="3.5" fill="#D64545" />
                ) : null
              ))}

              {peak && peak.value > 0 && (
                <circle cx={peak.x} cy={peak.y} r="5" fill="#fff" stroke={LINE} strokeWidth="2" />
              )}
              {last && hover == null && (
                <circle cx={last.x} cy={last.y} r="4.5" fill={LINE} />
              )}

              {labelIndexes.map((index) => {
                const point = plot.main[index]
                if (!point) return null
                const isToday = index === todayIndex
                const anchor = index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle'
                return (
                  <text
                    key={`x-${point.label}`}
                    x={point.x}
                    y={height - 6}
                    textAnchor={anchor}
                    fontSize="12"
                    fontWeight={isToday ? 700 : 400}
                    fill={isToday ? '#6D1619' : '#7A6563'}
                  >
                    {isToday ? 'Hôm nay' : shortAxisLabel(point.label, g)}
                  </text>
                )
              })}

              {active && (
                <g pointerEvents="none">
                  <line
                    x1={active.x}
                    x2={active.x}
                    y1={PAD.t}
                    y2={plot.baseline}
                    stroke="#2D1600"
                    strokeOpacity="0.22"
                    strokeWidth="1"
                  />
                  <circle cx={active.x} cy={active.cy} r="5" fill={LINE} stroke="#fff" strokeWidth="2" />
                </g>
              )}
            </svg>

            {hasCompare && (
              <div
                className="pointer-events-none absolute rounded-full border bg-white px-2 py-0.5 text-[11px]"
                style={{ left: PAD.l, top: 0, borderColor: '#EFE3E1', color: '#6B5654' }}
              >
                {referenceCaption(g)} · {formatMoneyCompact(avg)}
              </div>
            )}

            {peak && peak.value > 0 && hover == null && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 rounded-full border bg-white px-2 py-0.5 text-[11px] font-semibold text-on-surface"
                style={{
                  left: peak.x,
                  top: peak.cy < 40 ? peak.cy + 10 : peak.cy - 26,
                  borderColor: '#EFE3E1',
                }}
              >
                Đỉnh {formatMoneyCompact(peak.value)}
              </div>
            )}

            {last && hover == null && (
              <div
                className="pointer-events-none absolute rounded-full px-2 py-0.5 text-[11px] font-bold text-white"
                style={{
                  background: LINE,
                  left: last.x > width * 0.72 ? last.x - 78 : last.x + 10,
                  top: Math.max(8, last.cy - 26),
                }}
              >
                {formatMoneyCompact(last.value)}
              </div>
            )}

            {active && (
              <div
                className="pointer-events-none absolute z-10 rounded-[10px] border bg-white px-3 py-2 text-[12px] shadow-[0_8px_24px_rgba(45,22,0,0.08)]"
                style={{ left: tooltipLeft, top: 28, width: TOOLTIP_W, borderColor: '#EADBD9', color: '#2D1600' }}
              >
                <div className="mb-1 font-bold">{tooltipTitle(active.label, g)}</div>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: '#6B5654' }}>{valueCaption(g)}</span>
                  <strong className="tabular-nums">{formatMoneyVnd(active.value)}</strong>
                </div>
                {isDay && (
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: '#6B5654' }}>Phát sinh trong ngày</span>
                    <span className="tabular-nums" style={{ color: active.daily > 0 ? '#146C3A' : '#6B5654' }}>
                      {active.daily > 0 ? `+${formatMoneyVnd(active.daily)}` : formatMoneyVnd(0)}
                    </span>
                  </div>
                )}
                {active.refund > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: '#6B5654' }}>Hoàn</span>
                    <span className="tabular-nums" style={{ color: '#9B1C1C' }}>{formatMoneyVnd(active.refund)}</span>
                  </div>
                )}
                {hasCompare && avg > 0 && (
                  <div className="mt-1 border-t pt-1" style={{ borderColor: '#F3ECEA', color: '#6B5654' }}>
                    So với TB kỳ trước:{' '}
                    {active.value >= avg
                      ? `gấp ${formatPercent(active.value / avg)} lần`
                      : `bằng ${formatPercent((active.value / avg) * 100)}%`}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px]" style={{ color: '#6B5654' }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-4 rounded-full" style={{ background: LINE }} />
              {seriesCaption(g)}
            </span>
            {hasCompare && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: COMPARE }} />
                Trung bình kỳ trước
              </span>
            )}
            {isDay && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-[3px] rounded-sm" style={{ background: LINE }} />
                Ngày có giao dịch
              </span>
            )}
            {isDay && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: '#D64545' }} />
                Ngày có hoàn tiền
              </span>
            )}
          </div>

          {insightsError && !insightsReady && (
            <p className="text-xs" style={{ color: '#6B5654' }}>
              Không tải được nhận xét theo ngày.{' '}
              {onRetryInsights && (
                <button type="button" className="font-semibold" style={{ color: '#6D1619' }} onClick={onRetryInsights}>
                  Thử lại
                </button>
              )}
            </p>
          )}
          {insightsReady && (
          <div
            className={`grid grid-cols-1 border-t sm:grid-cols-2 ${insightCells.length > 3 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}
            style={{ borderColor: '#F3ECEA' }}
          >
            {insightCells.map((cell) => (
              <div key={cell.label} className="border-[#F3ECEA] px-3 py-3 lg:border-l lg:first:border-l-0">
                <p className="text-[12px]" style={{ color: '#7A6563' }}>{cell.label}</p>
                <p
                  className="mt-1 text-sm font-semibold tabular-nums"
                  style={{ color: cell.tone === 'bad' ? '#9B1C1C' : '#2D1600' }}
                >
                  {cell.value}
                </p>
              </div>
            ))}
          </div>
          )}
        </>
      )}
      </WidgetState>
    </div>
  )
}
