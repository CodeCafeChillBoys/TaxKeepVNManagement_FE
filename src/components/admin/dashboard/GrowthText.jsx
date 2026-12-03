import { formatPercent } from '@/utils/adminDashboardUtils'

function TrendArrow({ up }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
      {up ? (
        <path d="M3.2 8.8 L8.8 3.2 M5.2 3.2 H8.8 V6.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M3.2 3.2 L8.8 8.8 M5.2 8.8 H8.8 V5.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

/** % tăng/giảm: chữ màu + mũi tên, không nền viên thuốc. "Mới" khi kỳ trước = 0. */
export function GrowthText({ growth, className = '' }) {
  if (!growth) return null
  if (growth.kind === 'new') {
    return (
      <span className={`font-semibold ${className}`} style={{ color: '#146C3A' }}>
        Mới
      </span>
    )
  }
  const n = Number(growth.value)
  if (!Number.isFinite(n)) return null
  const up = n > 0
  const down = n < 0
  const color = up ? '#146C3A' : down ? '#9B1C1C' : '#6B5654'
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${className}`} style={{ color }}>
      {n !== 0 && <TrendArrow up={up} />}
      {formatPercent(Math.abs(n))}%
    </span>
  )
}
