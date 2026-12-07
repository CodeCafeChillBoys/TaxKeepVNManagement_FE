import { formatMoneyCompact, formatMoneyVnd, formatPercent } from '@/utils/adminDashboardUtils'

const COLORS = ['#6D1619', '#A8A29E', '#D64545', '#D4954D']

/**
 * @param {{ segments: { label: string, value: number }[], centerLabel?: string, formatValue?: (n:number)=>string }} props
 */
export function Donut({ segments = [], centerLabel = 'Tổng', formatValue = formatMoneyVnd }) {
  const total = segments.reduce((s, x) => s + (Number(x.value) || 0), 0)

  if (total <= 0) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-28 w-28 rounded-full"
          style={{
            background:
              'radial-gradient(circle at center, white 52%, transparent 53%), conic-gradient(#d6d3d1 0 100%)',
          }}
          aria-label="Chưa có dữ liệu"
        />
        <p className="text-xs text-on-surface-variant">Chưa có dữ liệu</p>
      </div>
    )
  }

  const centerValue =
    formatValue === formatMoneyVnd ? formatMoneyCompact(total) : formatValue(total)
  const percents = segments.map((seg) => ((Number(seg.value) || 0) / total) * 100)
  const stops = percents.map((pct, i) => {
    const start = percents.slice(0, i).reduce((sum, p) => sum + p, 0)
    const end = start + pct
    return `${COLORS[i % COLORS.length]} ${start}% ${end}%`
  })

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div
        className="relative h-28 w-28 shrink-0 rounded-full"
        style={{
          background: `radial-gradient(circle at center, white 52%, transparent 53%), conic-gradient(${stops.join(', ')})`,
        }}
        role="img"
        aria-label={`${centerLabel}: ${formatValue(total)}`}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[10px] text-on-surface-variant">{centerLabel}</span>
          <span className="text-[11px] font-bold leading-tight text-on-surface whitespace-nowrap">
            {centerValue}
          </span>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5 text-xs w-full">
        {segments.map((seg, i) => {
          const pct = ((Number(seg.value) || 0) / total) * 100
          return (
            <li key={seg.label} className="flex items-start gap-1.5">
              <span
                className="mt-1 h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ background: COLORS[i % COLORS.length] }}
              />
              <span className="min-w-0 flex flex-col">
                <span className="text-on-surface">{seg.label}</span>
                <span className="text-on-surface-variant">
                  {formatValue(seg.value)} · {formatPercent(pct)}%
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
