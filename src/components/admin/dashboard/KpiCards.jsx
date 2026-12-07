import {
  calcGrowth,
  formatMoneyCompact,
  formatMoneyVnd,
  formatPercent,
} from '@/utils/adminDashboardUtils'
import { GrowthText } from '@/components/admin/dashboard/GrowthText'

function Cell({ label, value, title, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-5 py-4">
      <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: '#6B5654' }}>
        {label}
      </p>
      <p className="text-[30px] font-bold leading-none tabular-nums" style={{ color: '#6D1619' }} title={title}>
        {value}
      </p>
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px]" style={{ color: '#6B5654' }}>
        {children}
      </p>
    </div>
  )
}

export function KpiCards({ overview, compareOverview, compareRange }) {
  if (!overview) return null

  const showCompare = Boolean(compareOverview)
  const cu = compareOverview || {}
  const u = overview.users || {}
  const r = overview.revenue || {}
  const c = overview.consultations || {}
  const t = overview.taxOperations || {}
  const pu = cu.users || {}
  const pr = cu.revenue || {}
  const pc = cu.consultations || {}
  const pt = cu.taxOperations || {}

  const userGrowth = showCompare ? calcGrowth(u.newUsersInPeriod, pu.newUsersInPeriod) : null
  const revenueGrowth = showCompare ? calcGrowth(r.totalPlatformRevenue, pr.totalPlatformRevenue) : null
  const bookingGrowth = showCompare ? calcGrowth(c.totalBookingsInPeriod, pc.totalBookingsInPeriod) : null
  const dossierGrowth = showCompare
    ? calcGrowth(t.lockedSettlementDossiersInPeriod, pt.lockedSettlementDossiersInPeriod)
    : null
  const previousMoney = formatMoneyCompact(pr.totalPlatformRevenue)

  return (
    <div className="overflow-hidden rounded-xl border bg-surface-container-lowest" style={{ borderColor: '#EFE3E1' }}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] divide-x divide-y divide-[#F3ECEA]">
        <Cell label="Người dùng" value={u.totalUsers ?? 0}>
          {showCompare && <GrowthText growth={userGrowth} />}
          <span>
            +{u.newUsersInPeriod ?? 0} mới · {u.activeExperts ?? 0} chuyên gia hoạt động
          </span>
        </Cell>
        <Cell
          label="Doanh thu sàn"
          value={formatMoneyCompact(r.totalPlatformRevenue)}
          title={formatMoneyVnd(r.totalPlatformRevenue)}
        >
          {showCompare && <GrowthText growth={revenueGrowth} />}
          {showCompare && compareRange && <span>so với {previousMoney} kỳ trước</span>}
        </Cell>
        <Cell label="Ca tư vấn" value={c.totalBookingsInPeriod ?? 0}>
          {showCompare && <GrowthText growth={bookingGrowth} />}
          <span>
            hoàn thành {formatPercent(c.completionRatePercent) ?? 0}% · đánh giá{' '}
            {formatPercent(c.averageExpertRating) ?? 0}/5
          </span>
        </Cell>
        <Cell label="Hồ sơ quyết toán khóa" value={t.lockedSettlementDossiersInPeriod ?? 0}>
          {showCompare && <GrowthText growth={dossierGrowth} />}
          <span>
            trong kỳ · tổng {t.totalLockedSettlementDossiers ?? 0} · NPT hiệu lực {t.totalActiveDependents ?? 0}
          </span>
        </Cell>
      </div>
    </div>
  )
}
