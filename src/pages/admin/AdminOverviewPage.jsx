import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAdminDashboardData } from '@/hooks/useAdminDashboardData'
import {
  consultationSegments,
  formatPercent,
} from '@/utils/adminDashboardUtils'
import { WidgetState } from '@/components/admin/dashboard/WidgetState'
import { WidgetErrorBoundary } from '@/components/admin/dashboard/WidgetErrorBoundary'
import { KpiCards } from '@/components/admin/dashboard/KpiCards'
import { AlertStrip } from '@/components/admin/dashboard/AlertStrip'
import { RevenueChart } from '@/components/admin/dashboard/RevenueChart'
import { PlanBars } from '@/components/admin/dashboard/PlanBars'
import { Donut } from '@/components/admin/dashboard/Donut'
import { SettlementFunnel } from '@/components/admin/dashboard/SettlementFunnel'
import { OcrHealth } from '@/components/admin/dashboard/OcrHealth'
import { TopExperts } from '@/components/admin/dashboard/TopExperts'
import { RecentActivities } from '@/components/admin/dashboard/RecentActivities'
import { WalletCard } from '@/components/admin/dashboard/WalletCard'
import { TopSpecializations } from '@/components/admin/dashboard/TopSpecializations'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const CARD = 'rounded-xl border bg-surface-container-lowest p-5 flex flex-col gap-3 min-w-0'
const CARD_STYLE = { borderColor: '#EFE3E1' }
const DATE_INPUT =
  'h-11 rounded-[10px] border bg-white px-3 text-sm text-on-surface'
const DATE_STYLE = { borderColor: '#EFE3E1' }
const SECTION_TITLE = 'text-base font-bold text-on-surface'

function viewStatus(widget) {
  if (!widget || widget.status === 'idle') return 'loading'
  return widget.status
}

function formatSpan(range) {
  if (!range?.fromDate || !range?.toDate) return ''
  const [, m1, d1] = String(range.fromDate).split('-')
  const [y2, m2, d2] = String(range.toDate).split('-')
  return `${d1}/${m1} – ${d2}/${m2}/${y2}`
}

function QuotaLine({ quota }) {
  if (!quota) return null
  const nearAi = Number(quota.usersNearAiLimitCount) || 0
  const nearOcr = Number(quota.usersNearOcrLimitCount) || 0
  return (
    <div className="space-y-1 border-t pt-3 text-xs" style={{ borderColor: '#F3ECEA', color: '#6B5654' }}>
      <p>
        Quota tháng {quota.currentPeriodMonth || '—'}:{' '}
        <strong className="text-on-surface">{quota.totalAiQuestionsUsed ?? 0}</strong> câu AI ·{' '}
        <strong className="text-on-surface">{quota.totalOcrScansUsed ?? 0}</strong> lượt OCR
      </p>
      {(nearAi > 0 || nearOcr > 0) && (
        <p className="font-semibold" style={{ color: '#9B1C1C' }}>
          Cảnh báo: {nearAi} user gần hết AI, {nearOcr} user gần hết OCR
        </p>
      )}
    </div>
  )
}

const QUICK = [
  { id: '7', label: '7 ngày' },
  { id: '30', label: '30 ngày' },
  { id: '90', label: '90 ngày' },
]

export function AdminOverviewPage() {
  const {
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
    retry,
  } = useAdminDashboardData()

  const { fromDate, toDate } = range
  const currentYear = new Date().getFullYear()
  const years = [currentYear, currentYear - 1]
  const compareSpan = compareMode === 'custom' ? formatSpan(compareRange) : ''
  const showCompare = compareMode !== 'none' && !compareError && Boolean(compareRange)
  const chartWidget = granularity === 'DAY' ? dailyRevenue : revenue

  const subtitle = useMemo(() => {
    const parts = [`Dữ liệu ${formatSpan(range)}`]
    if (showCompare) parts.push(`so với ${formatSpan(compareRange)}`)
    if (updatedAtHm) parts.push(`cập nhật ${updatedAtHm}`)
    return parts.join(' · ')
  }, [range, showCompare, compareRange, updatedAtHm])

  const kpiResetKey = useMemo(
    () => [overview.data, compareOverview.data],
    [overview.data, compareOverview.data]
  )
  const revenueResetKey = useMemo(
    () => [revenue.data, dailyRevenue.data, overview.data?.revenue ?? null],
    [revenue.data, dailyRevenue.data, overview.data]
  )
  const businessResetKey = useMemo(
    () => [operations.data, overview.data?.consultations ?? null],
    [operations.data, overview.data]
  )

  const showOperations = isEnabled('operations')
  const showOverview = isEnabled('overview')
  const consultations = overview.data?.consultations
  const ratingLabel = formatPercent(consultations?.averageExpertRating) ?? '—'
  const previousRevenue =
    showCompare && compareOverview.status === 'success' ? compareOverview.data?.revenue ?? null : null
  const compareTotal = previousRevenue ? Number(previousRevenue.totalPlatformRevenue) || 0 : null

  return (
    <div className="flex flex-col gap-4 p-4 pb-10 tabular-nums sm:p-6 lg:p-space-xl">
      <header className="flex flex-col gap-4 min-[1400px]:flex-row min-[1400px]:items-start min-[1400px]:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-tight text-on-surface">Tổng quan hệ thống</h1>
          <p className="mt-1 text-sm" style={{ color: '#6B5654' }}>{subtitle}</p>
        </div>
        <div className="flex flex-col items-stretch gap-2 min-[1400px]:shrink-0 min-[1400px]:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-[10px] border" style={{ borderColor: '#EFE3E1' }}>
              {QUICK.map((item) => {
                const on = rangePreset === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setQuickRange(Number(item.id))}
                    className="h-11 px-3 text-sm font-semibold"
                    style={{ background: on ? '#6D1619' : '#fff', color: on ? '#fff' : '#6B5654' }}
                  >
                    {item.label}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={showCustomRange}
                className="h-11 px-3 text-sm font-semibold"
                style={{
                  background: rangePreset === 'custom' ? '#6D1619' : '#fff',
                  color: rangePreset === 'custom' ? '#fff' : '#6B5654',
                }}
              >
                Tùy chọn
              </button>
            </div>
            <Select value={compareMode} onValueChange={setCompareMode}>
              {/* Nhãn nằm trong ô chọn để cả hàng điều khiển cùng chiều cao, thẳng hàng */}
              <SelectTrigger className="h-11 w-auto min-w-[13.5rem] justify-start gap-1.5 [&>svg]:ml-auto" aria-label="So sánh với">
                <span className="text-xs font-semibold" style={{ color: '#6B5654' }}>So với</span>
                <SelectValue placeholder="Kỳ liền trước" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="previous">Kỳ liền trước</SelectItem>
                <SelectItem value="custom">Khoảng tùy chọn</SelectItem>
                <SelectItem value="none">Không so sánh</SelectItem>
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[10px] px-4 text-sm font-bold text-white"
              style={{ background: '#6D1619' }}
            >
              <span className={`material-symbols-outlined text-[18px] ${refreshing ? 'animate-spin' : ''}`}>
                refresh
              </span>
              Làm mới
            </button>
          </div>
          {rangePreset === 'custom' && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: '#6B5654' }}>
                Từ ngày
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setRange(e.target.value, toDate)}
                  className={DATE_INPUT}
                  style={DATE_STYLE}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: '#6B5654' }}>
                Đến ngày
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setRange(fromDate, e.target.value)}
                  className={DATE_INPUT}
                  style={DATE_STYLE}
                />
              </label>
            </div>
          )}
          {compareMode === 'custom' && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold" style={{ color: '#6B5654' }}>
                Ngày bắt đầu
                <input
                  type="date"
                  value={compareStart || ''}
                  onChange={(e) => setCompareStart(e.target.value)}
                  className={DATE_INPUT}
                  style={DATE_STYLE}
                />
              </label>
              {compareSpan && (
                <p className="pb-3 text-xs" style={{ color: '#6B5654' }}>{compareSpan}</p>
              )}
            </div>
          )}
          {dateError && <p className="text-xs font-medium" style={{ color: '#9B1C1C' }}>{dateError}</p>}
          {compareError && <p className="text-xs font-medium" style={{ color: '#9B1C1C' }}>{compareError}</p>}
        </div>
      </header>

      {isEnabled('action_queue') && (
        <WidgetErrorBoundary title="Việc cần xử lý" resetKey={actionQueue.data}>
          <WidgetState status={viewStatus(actionQueue)} error={actionQueue.error} onRetry={() => retry('action_queue')}>
            <AlertStrip data={actionQueue.data} />
          </WidgetState>
        </WidgetErrorBoundary>
      )}

      {showOverview && (
        <WidgetErrorBoundary title="Chỉ số" resetKey={kpiResetKey}>
          <WidgetState status={viewStatus(overview)} error={overview.error} onRetry={() => retry('overview')}>
            <KpiCards
              overview={overview.data}
              compareOverview={compareOverview.status === 'success' && showCompare ? compareOverview.data : null}
              compareRange={showCompare ? compareRange : null}
            />
          </WidgetState>
        </WidgetErrorBoundary>
      )}

      {isEnabled('revenue_trends') && (
        <WidgetErrorBoundary title="Doanh thu" resetKey={revenueResetKey}>
          <section className="rounded-xl border bg-surface-container-lowest p-6 sm:p-7" style={CARD_STYLE}>
            <RevenueChart
              dailyPoints={dailyRevenue.status === 'success' ? dailyRevenue.data?.timeSeries || [] : []}
              bucketPoints={revenue.status === 'success' ? revenue.data?.timeSeries || [] : []}
              leadFrom={chartLeadFrom}
              granularity={granularity}
              onGranularity={setGranularityManual}
              range={range}
              compareRange={showCompare ? compareRange : null}
              compareTotal={compareTotal}
              periodRevenue={overview.status === 'success' ? overview.data?.revenue : null}
              previousRevenue={previousRevenue}
              status={viewStatus(chartWidget)}
              error={chartWidget.error}
              onRetry={() => {
                retry('revenue_trends')
                retry('revenue_daily')
              }}
              insightsReady={dailyRevenue.status === 'success'}
              insightsError={dailyRevenue.status === 'error' ? dailyRevenue.error : null}
              onRetryInsights={() => retry('revenue_daily')}
            />
          </section>
        </WidgetErrorBoundary>
      )}

      {(isEnabled('revenue_trends') || showOverview) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4">
          {isEnabled('revenue_trends') && (
            <section className={CARD} style={CARD_STYLE}>
              <h2 className={SECTION_TITLE}>Doanh thu theo nguồn & gói</h2>
              <WidgetState
                status={viewStatus(revenue)}
                error={revenue.error}
                onRetry={() => retry('revenue_trends')}
                minHeight="min-h-[180px]"
              >
                {overview.status === 'error' && (
                  <p className="text-xs" style={{ color: '#6B5654' }}>
                    Không tải được nguồn doanh thu.{' '}
                    <button type="button" className="font-semibold" style={{ color: '#6D1619' }} onClick={() => retry('overview')}>
                      Thử lại
                    </button>
                  </p>
                )}
                <PlanBars
                  plans={revenue.data?.subscriptionByPlan || []}
                  revenue={overview.status === 'success' ? overview.data?.revenue : null}
                  billingCycle={revenue.data?.subscriptionByBillingCycle}
                />
              </WidgetState>
            </section>
          )}
          {isEnabled('revenue_trends') && (
            <section className={CARD} style={CARD_STYLE}>
              <h2 className={SECTION_TITLE}>Ví & dòng tiền</h2>
              <WidgetState
                status={viewStatus(revenue)}
                error={revenue.error}
                onRetry={() => retry('revenue_trends')}
                minHeight="min-h-[140px]"
              >
                <WalletCard
                  cashflow={revenue.data?.walletCashflow}
                  escrowHeld={overview.data?.revenue?.currentEscrowHeldAmount}
                />
              </WidgetState>
            </section>
          )}
        </div>
      )}

      {(showOperations || showOverview) && (
        <WidgetErrorBoundary title="Thuế, OCR và tư vấn" resetKey={businessResetKey}>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
            {showOperations && (
              <section className={CARD} style={CARD_STYLE}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={SECTION_TITLE}>Quyết toán thuế</h2>
                  <Select value={String(taxYear)} onValueChange={setTaxYear}>
                    <SelectTrigger className="h-9 w-[112px] gap-1 px-2.5">
                      <SelectValue placeholder="Năm thuế" />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((y) => (
                        <SelectItem key={y} value={String(y)}>
                          Năm {y}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <WidgetState
                  status={viewStatus(operations)}
                  error={operations.error}
                  onRetry={() => retry('operations')}
                  minHeight="min-h-[200px]"
                >
                  <SettlementFunnel funnel={operations.data?.settlementFunnel} />
                </WidgetState>
              </section>
            )}

            {showOperations && (
              <section className={CARD} style={CARD_STYLE}>
                <h2 className={SECTION_TITLE}>AI đọc chứng từ (OCR)</h2>
                <WidgetState
                  status={viewStatus(operations)}
                  error={operations.error}
                  onRetry={() => retry('operations')}
                  minHeight="min-h-[200px]"
                >
                  <div className="flex flex-col gap-3">
                    <OcrHealth ocr={operations.data?.ocrHealth} />
                    <QuotaLine quota={operations.data?.aiQuota} />
                  </div>
                </WidgetState>
              </section>
            )}

            {showOverview && (
              <section className={CARD} style={CARD_STYLE}>
                <h2 className={SECTION_TITLE}>Tư vấn chuyên gia</h2>
                <WidgetState
                  status={viewStatus(overview)}
                  error={overview.error}
                  onRetry={() => retry('overview')}
                  minHeight="min-h-[200px]"
                >
                  <div className="flex flex-col gap-3">
                    <Donut
                      segments={consultationSegments(consultations)}
                      centerLabel="Ca tư vấn"
                      formatValue={String}
                    />
                    <TopSpecializations items={top.data?.topSpecializations} />
                    <div className="flex items-center justify-between gap-2 text-xs" style={{ color: '#6B5654' }}>
                      <span>
                        Đánh giá trung bình {ratingLabel}/5 · {consultations?.totalPublishedReviews ?? 0} lượt
                      </span>
                      <Link to="/admin/quan-ly-chuyen-gia" className="shrink-0 font-semibold" style={{ color: '#6D1619' }}>
                        Chi tiết →
                      </Link>
                    </div>
                  </div>
                </WidgetState>
              </section>
            )}
          </div>
        </WidgetErrorBoundary>
      )}

      {isEnabled('top_performers') && (
        <WidgetErrorBoundary title="Chuyên gia và hoạt động" resetKey={top.data}>
          <WidgetState
            status={viewStatus(top)}
            error={top.error}
            onRetry={() => retry('top_performers')}
            minHeight="min-h-[180px]"
          >
            <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-4">
              <section className={CARD} style={CARD_STYLE}>
                <h2 className={SECTION_TITLE}>Top chuyên gia</h2>
                <TopExperts experts={top.data?.topExperts || []} />
              </section>
              <section className={CARD} style={CARD_STYLE}>
                <h2 className={SECTION_TITLE}>Hoạt động gần đây</h2>
                <RecentActivities activities={top.data?.recentActivities || []} />
              </section>
            </div>
          </WidgetState>
        </WidgetErrorBoundary>
      )}
    </div>
  )
}
