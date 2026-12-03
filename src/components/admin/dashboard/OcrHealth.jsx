import { docTypeLabel, formatPercent } from '@/utils/adminDashboardUtils'

export function OcrHealth({ ocr }) {
  if (!ocr) return null
  const byType = Object.entries(ocr.byDocType || {})
  const max = Math.max(...byType.map(([, n]) => Number(n) || 0), 1)
  const confPct = (Number(ocr.averageConfidence) || 0) * 100

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 border-y" style={{ borderColor: '#F3ECEA' }}>
        <div className="py-3 pr-3">
          <div className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: '#6B5654' }}>
            Tỉ lệ đạt ngưỡng
          </div>
          <div className="text-[24px] font-bold tabular-nums" style={{ color: '#146C3A' }}>
            {formatPercent(ocr.passRatePercent) ?? 0}%
          </div>
        </div>
        <div className="border-l py-3 pl-4" style={{ borderColor: '#F3ECEA' }}>
          <div className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: '#6B5654' }}>
            Độ tin cậy trung bình
          </div>
          <div className="text-[24px] font-bold tabular-nums text-on-surface">
            {formatPercent(confPct) ?? 0}%
          </div>
        </div>
      </div>
      {ocr.isLowConfidenceWarning && (
        <p className="text-xs font-semibold" style={{ color: '#9B1C1C' }}>
          Cảnh báo: tỉ lệ OCR độ tin cậy thấp đang vượt ngưỡng.
        </p>
      )}
      {byType.length > 0 && (
        <ul className="flex flex-col gap-2">
          {byType.map(([type, count]) => {
            const n = Number(count) || 0
            const pct = (n / max) * 100
            const label = docTypeLabel(type)
            return (
              <li key={type} className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[11px]">
                  <span className="truncate text-on-surface">{label}</span>
                  <span className="font-semibold tabular-nums">{n}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#F3ECEA]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, background: '#B67B37' }}
                    title={`${label}: ${n}`}
                    aria-label={`${label}: ${n}`}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
