import { formatMoneyCompact, formatMoneyVnd } from '@/utils/adminDashboardUtils'

export function SettlementFunnel({ funnel }) {
  if (!funnel) return null
  const steps = [
    { key: 'draftTaxPeriods', label: 'Kỳ thuế đang khai', value: funnel.draftTaxPeriods, color: '#6D1619' },
    { key: 'lockedDossiers', label: 'Hồ sơ đã khóa', value: funnel.lockedDossiers, color: '#6D1619' },
    { key: 'exportedZipDossiers', label: 'Đã xuất gói ZIP', value: funnel.exportedZipDossiers, color: '#C48A8C' },
  ]
  const max = Math.max(...steps.map((s) => Number(s.value) || 0), 1)

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {steps.map((s) => {
          const v = Number(s.value) || 0
          const pct = (v / max) * 100
          return (
            <li key={s.key} className="flex flex-col gap-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-on-surface">{s.label}</span>
                <span className="font-bold tabular-nums" style={{ color: '#6D1619' }}>
                  {v}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-[#F3ECEA]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: s.color }}
                  title={`${s.label}: ${v}`}
                  aria-label={`${s.label}: ${v}`}
                />
              </div>
            </li>
          )
        })}
      </ul>
      <div
        className="grid grid-cols-3 gap-2 border-t pt-3 text-[11px]"
        style={{ borderColor: '#F3ECEA', color: '#6B5654' }}
      >
        {[
          ['Phải nộp', funnel.totalTaxPayable, undefined],
          ['Được hoàn', funnel.totalRefundAmount, '#146C3A'],
          ['Còn nộp', funnel.totalDueAmount, undefined],
        ].map(([label, amount, color]) => (
          <div key={label} title={formatMoneyVnd(amount)}>
            {label}
            <div className="text-[13px] font-semibold text-on-surface" style={color ? { color } : undefined}>
              {formatMoneyCompact(amount)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
