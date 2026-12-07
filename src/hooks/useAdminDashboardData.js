import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminDashboardService } from '@/services/adminDashboardService'
import {
  DEFAULT_DASHBOARD_CONFIG,
  buildDateTimeParams,
  comparePeriodFromStart,
  daysInclusive,
  defaultDateRange,
  formatTimeHmVietnam,
  latestGeneratedAt,
  pairCompareSeries,
  previousPeriod,
  quickRange,
  resolveGranularity,
  toVietnamDateString,
  validateCompareRange,
  validateDateRange,
} from '@/utils/adminDashboardUtils'

const COMPARE_KEYS = ['compare_overview', 'compare_revenue']

function blank(status, data = null, error = null) {
  return { status, data, error }
}

function errMsg(e) {
  return e?.message || 'Không tải được'
}

function widgetEnabled(config, key) {
  return (config?.enabledWidgets || []).includes(key)
}

function mergeConfig(cfg) {
  return {
    ...DEFAULT_DASHBOARD_CONFIG,
    ...cfg,
    enabledWidgets:
      Array.isArray(cfg?.enabledWidgets) && cfg.enabledWidgets.length
        ? cfg.enabledWidgets
        : DEFAULT_DASHBOARD_CONFIG.enabledWidgets,
  }
}

function bootFilters() {
  const range = defaultDateRange(DEFAULT_DASHBOARD_CONFIG.defaultDateRangeDays)
  return {
    range,
    compareStart: previousPeriod(range.fromDate, range.toDate).fromDate,
  }
}

function addDaysYmd(ymd, delta) {
  const [y, m, d] = String(ymd).split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d) + delta * 86400000)
  const p = (n) => String(n).padStart(2, '0')
  return `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`
}

/** Lùi tối đa `lead` ngày, nhưng không vượt maxDateRangeDays của API. */
function leadFromDate(fromDate, toDate, maxDays, lead = 6) {
  if (!fromDate || !toDate || fromDate > toDate) return fromDate
  const span = daysInclusive(fromDate, toDate)
  const max = Math.max(1, Number(maxDays) || 365)
  const shift = Math.min(lead, Math.max(0, max - span))
  return addDaysYmd(fromDate, -shift)
}

function detectRangePreset(range) {
  const today = toVietnamDateString()
  for (const days of [7, 30, 90]) {
    const next = quickRange(days, today)
    if (next.fromDate === range?.fromDate && next.toDate === range?.toDate) return String(days)
  }
  return 'custom'
}

/** Độ chia: lựa chọn tay thắng; không có thì theo số ngày và config. */
function computeGranularity(fromDate, toDate, config, manual) {
  let days = 0
  if (fromDate && toDate && fromDate <= toDate) {
    days = daysInclusive(fromDate, toDate)
  }
  return resolveGranularity({
    days,
    configDefault: config?.defaultTrendGranularity,
    manual,
  })
}

/**
 * previous → kỳ liền trước; custom → bắt đầu compareStart, cùng độ dài;
 * none hoặc ngày không hợp lệ → null. compareError chặn gọi API.
 */
function resolveCompareQuery(mode, fromDate, toDate, compareStart) {
  if (mode === 'none' || !fromDate || !toDate || fromDate > toDate) {
    return { compareRange: null, compareError: null }
  }
  const main = { fromDate, toDate }
  if (mode === 'custom') {
    if (!compareStart) return { compareRange: null, compareError: null }
    const compareRange = comparePeriodFromStart(compareStart, fromDate, toDate)
    return { compareRange, compareError: validateCompareRange(compareRange, main) }
  }
  const compareRange = previousPeriod(fromDate, toDate)
  return { compareRange, compareError: validateCompareRange(compareRange, main) }
}

export function useAdminDashboardData() {
  const [boot] = useState(bootFilters)
  const [config, setConfig] = useState(DEFAULT_DASHBOARD_CONFIG)
  const [range, setRangeState] = useState(boot.range)
  const [dateError, setDateError] = useState(null)
  const [compareMode, setCompareModeState] = useState('previous')
  const [compareStart, setCompareStartState] = useState(boot.compareStart)
  const [manualGranularity, setManualGranularity] = useState(null)
  const [rangePreset, setRangePreset] = useState(() => detectRangePreset(boot.range))
  // Quyết toán luôn làm cho năm trước (năm nay quyết toán thu nhập năm ngoái)
  const [taxYear, setTaxYearState] = useState(() => new Date().getFullYear() - 1)
  const [refreshing, setRefreshing] = useState(false)

  const [overview, setOverview] = useState(() => blank('idle'))
  const [actionQueue, setActionQueue] = useState(() => blank('idle'))
  const [revenue, setRevenue] = useState(() => blank('idle'))
  const [dailyRevenue, setDailyRevenue] = useState(() => blank('idle'))
  const [operations, setOperations] = useState(() => blank('idle'))
  const [top, setTop] = useState(() => blank('idle'))
  const [compareOverview, setCompareOverview] = useState(() => blank('idle'))
  const [compareRevenue, setCompareRevenue] = useState(() => blank('idle'))

  const fetchGens = useRef({
    overview: 0,
    action_queue: 0,
    revenue_trends: 0,
    revenue_daily: 0,
    operations: 0,
    top_performers: 0,
    compare_overview: 0,
    compare_revenue: 0,
  })
  const configReady = useRef(false)
  const configRef = useRef(DEFAULT_DASHBOARD_CONFIG)
  const rangeRef = useRef(boot.range)
  const compareModeRef = useRef('previous')
  const compareStartRef = useRef(boot.compareStart)
  const manualRef = useRef(null)
  const taxYearRef = useRef(taxYear)

  const bumpWidgetGen = useCallback((key) => {
    fetchGens.current[key] = (fetchGens.current[key] || 0) + 1
    return fetchGens.current[key]
  }, [])

  const bumpAllWidgetGens = useCallback(() => {
    for (const key of Object.keys(fetchGens.current)) {
      fetchGens.current[key] += 1
    }
  }, [])

  const loadWidget = useCallback(
    async (key, loader, setter) => {
      const gen = bumpWidgetGen(key)
      setter(blank('loading'))
      try {
        const data = await loader()
        if (gen !== fetchGens.current[key]) return
        setter(blank('success', data, null))
      } catch (e) {
        if (gen !== fetchGens.current[key]) return
        setter(blank('error', null, errMsg(e)))
      }
    },
    [bumpWidgetGen]
  )

  const idleCompare = useCallback(() => {
    bumpWidgetGen('compare_overview')
    bumpWidgetGen('compare_revenue')
    setCompareOverview(blank('idle'))
    setCompareRevenue(blank('idle'))
  }, [bumpWidgetGen])

  const loadWidgets = useCallback(
    async (opts = {}) => {
      const bypassCache = Boolean(opts.bypassCache)
      const only = opts.only
      const enabled = opts.config || configRef.current
      const from = opts.fromDate ?? rangeRef.current.fromDate
      const to = opts.toDate ?? rangeRef.current.toDate
      const mode = opts.compareMode ?? compareModeRef.current
      const start = opts.compareStart !== undefined ? opts.compareStart : compareStartRef.current
      const year = opts.taxYear ?? taxYearRef.current
      const manual = opts.manual !== undefined ? opts.manual : manualRef.current
      const gran =
        opts.granularity || computeGranularity(from, to, enabled, manual)
      const { fromDate: fromIso, toDate: toIso } = buildDateTimeParams(from, to)
      const { compareRange: cmpRange, compareError: cmpErr } = resolveCompareQuery(
        mode,
        from,
        to,
        start
      )
      const canCompare = Boolean(cmpRange) && !cmpErr
      const want = (key) => !only || only.includes(key)
      const tasks = []

      if (want('overview') && widgetEnabled(enabled, 'overview')) {
        tasks.push(
          loadWidget(
            'overview',
            () =>
              adminDashboardService.getOverview({
                fromDate: fromIso,
                toDate: toIso,
                comparePrevious: false,
                bypassCache,
              }),
            setOverview
          )
        )
      }
      if (want('action_queue') && widgetEnabled(enabled, 'action_queue')) {
        tasks.push(
          loadWidget(
            'action_queue',
            () => adminDashboardService.getActionQueue({ bypassCache }),
            setActionQueue
          )
        )
      }
      if (want('revenue_trends') && widgetEnabled(enabled, 'revenue_trends')) {
        tasks.push(
          loadWidget(
            'revenue_trends',
            () =>
              adminDashboardService.getRevenueTrends({
                fromDate: fromIso,
                toDate: toIso,
                granularity: gran,
                bypassCache,
              }),
            setRevenue
          )
        )
      }
      if (want('revenue_daily') && widgetEnabled(enabled, 'revenue_trends')) {
        const leadFrom = leadFromDate(from, to, enabled.maxDateRangeDays, 6)
        const leadParams = buildDateTimeParams(leadFrom, to)
        tasks.push(
          loadWidget(
            'revenue_daily',
            () =>
              adminDashboardService.getRevenueTrends({
                fromDate: leadParams.fromDate,
                toDate: leadParams.toDate,
                granularity: 'DAY',
                bypassCache,
              }),
            setDailyRevenue
          )
        )
      }
      if (want('operations') && widgetEnabled(enabled, 'operations')) {
        tasks.push(
          loadWidget(
            'operations',
            () =>
              adminDashboardService.getOperations({
                taxYear: year,
                fromDate: fromIso,
                toDate: toIso,
                bypassCache,
              }),
            setOperations
          )
        )
      }
      if (want('top_performers') && widgetEnabled(enabled, 'top_performers')) {
        tasks.push(
          loadWidget(
            'top_performers',
            () =>
              adminDashboardService.getTopPerformers({
                fromDate: fromIso,
                toDate: toIso,
                bypassCache,
              }),
            setTop
          )
        )
      }

      const cmpParams = canCompare
        ? buildDateTimeParams(cmpRange.fromDate, cmpRange.toDate)
        : null

      if (want('compare_overview') && widgetEnabled(enabled, 'overview')) {
        if (!canCompare) {
          bumpWidgetGen('compare_overview')
          setCompareOverview(blank('idle'))
        } else {
          tasks.push(
            loadWidget(
              'compare_overview',
              () =>
                adminDashboardService.getOverview({
                  fromDate: cmpParams.fromDate,
                  toDate: cmpParams.toDate,
                  comparePrevious: false,
                  bypassCache,
                }),
              setCompareOverview
            )
          )
        }
      }
      if (want('compare_revenue') && widgetEnabled(enabled, 'revenue_trends')) {
        if (!canCompare) {
          bumpWidgetGen('compare_revenue')
          setCompareRevenue(blank('idle'))
        } else {
          tasks.push(
            loadWidget(
              'compare_revenue',
              () =>
                adminDashboardService.getRevenueTrends({
                  fromDate: cmpParams.fromDate,
                  toDate: cmpParams.toDate,
                  granularity: gran,
                  bypassCache,
                }),
              setCompareRevenue
            )
          )
        }
      }

      await Promise.allSettled(tasks)
    },
    [bumpWidgetGen, loadWidget]
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let cfg
      try {
        cfg = mergeConfig(await adminDashboardService.getConfig())
      } catch {
        cfg = DEFAULT_DASHBOARD_CONFIG
      }
      if (cancelled) return
      const nextRange = defaultDateRange(cfg.defaultDateRangeDays)
      const start = previousPeriod(nextRange.fromDate, nextRange.toDate).fromDate
      configRef.current = cfg
      rangeRef.current = nextRange
      compareStartRef.current = start
      setConfig(cfg)
      setRangeState(nextRange)
      setRangePreset(detectRangePreset(nextRange))
      setCompareStartState(start)
      configReady.current = true
      await loadWidgets({
        config: cfg,
        fromDate: nextRange.fromDate,
        toDate: nextRange.toDate,
        compareMode: 'previous',
        compareStart: start,
        granularity: computeGranularity(nextRange.fromDate, nextRange.toDate, cfg, null),
        bypassCache: false,
      })
    })()
    return () => {
      cancelled = true
      bumpAllWidgetGens()
    }
  }, [loadWidgets, bumpAllWidgetGens])

  const commitRange = useCallback(
    (from, to, preset) => {
      const next = { fromDate: from, toDate: to }
      rangeRef.current = next
      setRangeState(next)
      setRangePreset(preset)
      const err = validateDateRange(from, to, configRef.current.maxDateRangeDays)
      setDateError(err)
      if (!err && compareModeRef.current !== 'custom') {
        const start = previousPeriod(from, to).fromDate
        compareStartRef.current = start
        setCompareStartState(start)
      }
      if (err || !configReady.current) return
      loadWidgets({
        fromDate: from,
        toDate: to,
        only: [
          'overview',
          'revenue_trends',
          'revenue_daily',
          'operations',
          'top_performers',
          'compare_overview',
          'compare_revenue',
        ],
      })
    },
    [loadWidgets]
  )

  const setRange = useCallback((from, to) => commitRange(from, to, 'custom'), [commitRange])

  const setQuickRange = useCallback(
    (days) => {
      const next = quickRange(days, toVietnamDateString())
      commitRange(next.fromDate, next.toDate, String(days))
    },
    [commitRange]
  )

  const showCustomRange = useCallback(() => setRangePreset('custom'), [])

  const setCompareMode = useCallback(
    (mode) => {
      compareModeRef.current = mode
      setCompareModeState(mode)
      if (!configReady.current) return
      if (mode === 'none') {
        idleCompare()
        return
      }
      const { fromDate, toDate } = rangeRef.current
      let start = compareStartRef.current
      if (mode === 'custom' && !start && fromDate && toDate && fromDate <= toDate) {
        start = previousPeriod(fromDate, toDate).fromDate
        compareStartRef.current = start
        setCompareStartState(start)
      }
      const dateErr = validateDateRange(fromDate, toDate, configRef.current.maxDateRangeDays)
      if (dateErr) return
      const { compareRange: cmpRange, compareError: cmpErr } = resolveCompareQuery(
        mode,
        fromDate,
        toDate,
        start
      )
      if (!cmpRange || cmpErr) {
        idleCompare()
        return
      }
      loadWidgets({ compareMode: mode, compareStart: start, only: COMPARE_KEYS })
    },
    [idleCompare, loadWidgets]
  )

  const setCompareStart = useCallback(
    (start) => {
      compareStartRef.current = start
      setCompareStartState(start)
      if (!configReady.current) return
      const mode = compareModeRef.current
      if (mode === 'none') {
        idleCompare()
        return
      }
      const { fromDate, toDate } = rangeRef.current
      const dateErr = validateDateRange(fromDate, toDate, configRef.current.maxDateRangeDays)
      if (dateErr) return
      const { compareRange: cmpRange, compareError: cmpErr } = resolveCompareQuery(
        mode,
        fromDate,
        toDate,
        start
      )
      if (!cmpRange || cmpErr) {
        idleCompare()
        return
      }
      loadWidgets({ compareStart: start, only: COMPARE_KEYS })
    },
    [idleCompare, loadWidgets]
  )

  const setGranularityManual = useCallback(
    (g) => {
      manualRef.current = g
      setManualGranularity(g)
      if (!configReady.current) return
      const { fromDate, toDate } = rangeRef.current
      const err = validateDateRange(fromDate, toDate, configRef.current.maxDateRangeDays)
      if (err) return
      loadWidgets({
        manual: g,
        only: ['revenue_trends', 'compare_revenue'],
      })
    },
    [loadWidgets]
  )

  const setTaxYear = useCallback(
    (year) => {
      const y = Number(year)
      taxYearRef.current = y
      setTaxYearState(y)
      if (!configReady.current) return
      loadWidgets({ taxYear: y, only: ['operations'] })
    },
    [loadWidgets]
  )

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const { fromDate, toDate } = rangeRef.current
      const err = validateDateRange(fromDate, toDate, configRef.current.maxDateRangeDays)
      setDateError(err)
      if (err) return
      await loadWidgets({ bypassCache: true })
    } finally {
      setRefreshing(false)
    }
  }, [loadWidgets])

  const retry = useCallback(
    (key) => {
      if (!configReady.current) return
      if (key !== 'action_queue') {
        const { fromDate, toDate } = rangeRef.current
        const err = validateDateRange(fromDate, toDate, configRef.current.maxDateRangeDays)
        if (err) return
      }
      if (COMPARE_KEYS.includes(key)) {
        const { fromDate, toDate } = rangeRef.current
        const { compareRange: cmpRange, compareError: cmpErr } = resolveCompareQuery(
          compareModeRef.current,
          fromDate,
          toDate,
          compareStartRef.current
        )
        if (!cmpRange || cmpErr) {
          idleCompare()
          return
        }
      }
      loadWidgets({ only: [key] })
    },
    [idleCompare, loadWidgets]
  )

  const granularity = useMemo(
    () => computeGranularity(range.fromDate, range.toDate, config, manualGranularity),
    [range.fromDate, range.toDate, config, manualGranularity]
  )

  const { compareRange, compareError } = useMemo(
    () => resolveCompareQuery(compareMode, range.fromDate, range.toDate, compareStart),
    [compareMode, range.fromDate, range.toDate, compareStart]
  )

  const updatedAtHm = useMemo(() => {
    const iso = latestGeneratedAt([
      overview.status === 'success' ? overview.data : null,
      actionQueue.status === 'success' ? actionQueue.data : null,
      revenue.status === 'success' ? revenue.data : null,
      dailyRevenue.status === 'success' ? dailyRevenue.data : null,
      operations.status === 'success' ? operations.data : null,
      top.status === 'success' ? top.data : null,
    ])
    return formatTimeHmVietnam(iso)
  }, [overview, actionQueue, revenue, dailyRevenue, operations, top])

  const updatedAtLabel = updatedAtHm ? `Cập nhật lúc ${updatedAtHm}` : null

  const chartLeadFrom = useMemo(
    () => leadFromDate(range.fromDate, range.toDate, config.maxDateRangeDays, 6),
    [range.fromDate, range.toDate, config.maxDateRangeDays]
  )

  const compareSeriesReady =
    !compareError && Boolean(compareRange) && compareRevenue.status === 'success'

  const revenuePairs = useMemo(() => {
    const mainPoints = revenue.status === 'success' ? revenue.data?.timeSeries || [] : []
    const comparePoints = compareSeriesReady ? compareRevenue.data?.timeSeries || [] : []
    return pairCompareSeries(
      mainPoints,
      comparePoints,
      range,
      compareSeriesReady ? compareRange : null,
      granularity
    )
  }, [revenue, compareRevenue, compareSeriesReady, compareRange, range, granularity])

  const isEnabled = useCallback((key) => widgetEnabled(config, key), [config])

  return {
    config,
    range,
    setRange,
    rangePreset,
    setQuickRange,
    showCustomRange,
    dateError,
    compareMode,
    setCompareMode,
    compareStart,
    setCompareStart,
    compareRange,
    compareError,
    granularity,
    setGranularityManual,
    taxYear,
    setTaxYear,
    refresh,
    refreshing,
    updatedAtLabel,
    updatedAtHm,
    chartLeadFrom,
    isEnabled,
    overview,
    actionQueue,
    revenue,
    dailyRevenue,
    operations,
    top,
    compareOverview,
    compareRevenue,
    revenuePairs,
    retry,
  }
}
