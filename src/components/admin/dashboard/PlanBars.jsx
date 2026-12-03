import { formatMoneyCompact, formatMoneyVnd, formatPercent } from '@/utils/adminDashboardUtils'

function cycleAmount(cycle, key) {
  if (!cycle) return 0
  if (cycle[key] != null) return Number(cycle[key]) || 0
  const pascal = key.charAt(0).toUpperCase() + key.slice(1)
  return Number(cycle[pascal]) || 0
}

function SourceSplit({ revenue }) {
  const subscription = Number(revenue?.subscriptionRevenue) || 0
  const commission = Number(revenue?.platformCommissionRevenue) || 0
  const total = subscription + commission
  const subPct = total > 0 ? (subscription / total) * 100 : 0
  const comPct = total > 0 ? (commission / total) * 100 : 0
  const both = subscription > 0 && commission > 0

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-[#F3ECEA]">
        {subscription > 0 && (
          <div
            style={{
              width: `${subPct}%`,
              minWidth: both ? 4 : undefined,
              background: '#6D1619',
            }}
            title={formatMoneyVnd(subscription)}
          />
        )}
        {commission > 0 && (
          <div
            style={{
              width: `${comPct}%`,
              minWidth: both ? 4 : undefined,
              background: '#D4954D',
            }}
            title={formatMoneyVnd(commission)}
          />
        )}
      </div>
      <div className="flex flex-col gap-1 text-[13px]" style={{ color: '#6B5654' }}>
        <p className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-sm" style={{ background: '#6D1619' }} />
          Gói dịch vụ {formatMoneyCompact(subscription)} · {formatPercent(subPct) ?? 0}%
        </p>
        <p className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-sm" style={{ background: '#D4954D' }} />
          Hoa hồng tư vấn {formatMoneyCompact(commission)} · {formatPercent(comPct) ?? 0}%
        </p>
      </div>
    </div>
  )
}

export function PlanBars({ plans = [], revenue, billingCycle }) {
  const sorted = [...plans].sort(
    (a, b) => (Number(b.revenueInPeriod) || 0) - (Number(a.revenueInPeriod) || 0)
  )
  const max = Math.max(...sorted.map((p) => Number(p.revenueInPeriod) || 0), 1)
  const monthly = cycleAmount(billingCycle, 'monthly')
  const yearly = cycleAmount(billingCycle, 'yearly')

  return (
    <div className="flex flex-col gap-3">
      {revenue && (
        <>
          <SourceSplit revenue={revenue} />
          <div className="border-t" style={{ borderColor: '#F3ECEA' }} />
        </>
      )}
      {sorted.length === 0 ? (
        <p className="py-4 text-center text-sm" style={{ color: '#6B5654' }}>
          Chưa có doanh thu theo gói
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sorted.map((p) => {
            const amount = Number(p.revenueInPeriod) || 0
            const pct = (amount / max) * 100
            return (
              <li key={p.planId || p.slug || p.planName} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-on-surface">{p.planName}</span>
                  <span className="shrink-0" style={{ color: '#6B5654' }}>
                    {formatMoneyVnd(amount)} · {p.activeSubscribers ?? 0} người
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#F3ECEA]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: '#6D1619' }}
                    title={formatMoneyVnd(amount)}
                    aria-label={`${p.planName}: ${formatMoneyVnd(amount)}`}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-xs" style={{ color: '#6B5654' }}>
        Trả theo tháng {formatMoneyVnd(monthly)} · theo năm {formatMoneyVnd(yearly)}
      </p>
    </div>
  )
}
