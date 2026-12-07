import { formatMoneyVnd, formatPercent } from '@/utils/adminDashboardUtils'

export function TopExperts({ experts = [] }) {
  if (!experts.length) {
    return <p className="text-sm text-on-surface-variant py-6 text-center">Chưa có dữ liệu chuyên gia</p>
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm border-collapse [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
        <thead>
          <tr className="border-b text-[11px] uppercase tracking-wide whitespace-nowrap" style={{ borderColor: '#F3ECEA', color: '#7A6563' }}>
            <th className="pb-2 pr-2 font-bold" aria-label="Thứ tự" />
            <th className="pb-2 font-bold">Chuyên gia</th>
            <th className="pb-2 font-bold text-center">Đánh giá</th>
            <th className="pb-2 font-bold text-center">Ca HT</th>
            <th className="pb-2 font-bold text-right" title="Doanh thu ròng của chuyên gia trong kỳ">Doanh thu</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/20">
          {experts.map((e, index) => (
            <tr key={e.expertProfileId || e.userId}>
              <td className="py-2.5 pr-2 text-sm tabular-nums" style={{ color: '#7A6563' }}>
                {index + 1}
              </td>
              <td className="py-2.5">
                <div className="font-semibold text-on-surface">{e.fullName}</div>
                {e.jobTitle && (
                  <div className="text-[11px]" style={{ color: '#6B5654' }}>
                    {e.jobTitle}
                  </div>
                )}
              </td>
              <td className="py-2.5 text-center text-xs tabular-nums">
                {e.totalReviews > 0 ? (
                  <>
                    {formatPercent(e.rating) ?? 0}/5
                    <span style={{ color: '#6B5654' }}> ({e.totalReviews})</span>
                  </>
                ) : (
                  <span style={{ color: '#7A6563' }}>Chưa có</span>
                )}
              </td>
              <td className="py-2.5 text-center font-semibold">{e.completedBookingsInPeriod ?? 0}</td>
              <td className="py-2.5 text-right text-xs font-medium">
                {formatMoneyVnd(e.netRevenueInPeriod)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
