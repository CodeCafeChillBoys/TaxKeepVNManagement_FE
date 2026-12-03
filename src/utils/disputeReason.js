// Dịch mã lý do khiếu nại (SNAKE_CASE từ BE) sang tiếng Việt — dùng chung cho trang chuyên gia và dashboard
const DISPUTE_REASON_MAP = {
  WRONG_TAX_LAW_ADVICE: 'Tư vấn sai quy định pháp luật thuế',
  WRONG_ADVICE: 'Tư vấn sai quy định pháp luật thuế',
  BAD_ADVICE: 'Nội dung tư vấn không chính xác',
  UNPROFESSIONAL_BEHAVIOR: 'Thái độ ứng xử thiếu chuyên nghiệp',
  RUDE_BEHAVIOR: 'Thái độ ứng xử thiếu chuẩn mực',
  BAD_ATTITUDE: 'Thái độ tư vấn thiếu chuyên nghiệp',
  EARLY_DISCONNECT: 'Chuyên gia rời phòng sớm / không đủ thời lượng',
  SHORT_DURATION: 'Thời lượng tư vấn không đảm bảo theo lịch hẹn',
  INCOMPLETE_CONSULTATION: 'Buổi tư vấn chưa giải quyết đầy đủ nội dung',
  NETWORK_ISSUE: 'Sự cố đường truyền kết nối nghiêm trọng',
  CONNECTION_ISSUE: 'Sự cố kết nối mạng trong buổi tư vấn',
  TECHNICAL_ISSUE: 'Sự cố kỹ thuật âm thanh / hình ảnh',
  AUDIO_VIDEO_ISSUE: 'Sự cố âm thanh hoặc hình ảnh khi tư vấn',
  EXPERT_ABSENT: 'Chuyên gia vắng mặt trong phiên tư vấn',
  EXPERT_NO_SHOW: 'Chuyên gia vắng mặt không tham gia ca tư vấn',
  NO_SHOW: 'Chuyên gia vắng mặt trong phiên tư vấn',
  LATE_ARRIVAL: 'Chuyên gia vào phòng tư vấn muộn',
  EXPERT_LATE: 'Chuyên gia tham gia buổi tư vấn trễ giờ',
  POOR_QUALITY: 'Chất lượng tư vấn không đạt yêu cầu',
  LOW_QUALITY: 'Chất lượng buổi tư vấn chưa đạt cam kết',
  POOR_SERVICE_QUALITY: 'Chất lượng dịch vụ tư vấn không đạt yêu cầu',
  NOT_AS_DESCRIBED: 'Nội dung tư vấn không đúng mô tả chuyên môn',
  OVERCHARGED: 'Khiếu nại về mức phí tư vấn',
  FEE_DISPUTE: 'Tranh chấp về chi phí ca tư vấn',
  OTHER: 'Lý do khiếu nại khác',
}

export function formatDisputeReason(reason) {
  if (!reason) return 'Lý do khác'
  const raw = String(reason).trim()
  const key = raw.toUpperCase()
  if (DISPUTE_REASON_MAP[key]) return DISPUTE_REASON_MAP[key]

  // Nếu là mã code tiếng Anh dạng SNAKE_CASE
  if (/^[A-Z0-9_]+$/.test(key)) {
    return key
      .replace(/WRONG_TAX_LAW_ADVICE/g, 'Tư vấn sai quy định pháp luật thuế')
      .replace(/UNPROFESSIONAL_BEHAVIOR/g, 'Thái độ ứng xử thiếu chuyên nghiệp')
      .replace(/EARLY_DISCONNECT/g, 'Chuyên gia rời phòng sớm, không đủ thời lượng')
      .replace(/NETWORK_ISSUE/g, 'Sự cố đường truyền kết nối')
      .replace(/EXPERT_ABSENT|EXPERT_NO_SHOW|NO_SHOW/g, 'Chuyên gia vắng mặt trong ca tư vấn')
      .replace(/EXPERT_LATE|LATE_ARRIVAL/g, 'Chuyên gia vào phòng tư vấn muộn')
      .replace(/POOR_QUALITY|LOW_QUALITY/g, 'Chất lượng tư vấn không đạt yêu cầu')
      .replace(/TECHNICAL_ISSUE|CONNECTION_ISSUE/g, 'Sự cố kỹ thuật / kết nối')
      .replace(/WRONG|INCORRECT/g, 'Sai')
      .replace(/TAX_LAW|TAX/g, 'luật thuế')
      .replace(/ADVICE|CONSULTATION/g, 'tư vấn')
      .replace(/UNPROFESSIONAL|RUDE/g, 'thiếu chuyên nghiệp')
      .replace(/BEHAVIOR|ATTITUDE/g, 'Thái độ')
      .replace(/EARLY/g, 'sớm')
      .replace(/DISCONNECT|LEAVE/g, 'rời phòng / ngắt kết nối')
      .replace(/NETWORK|CONNECTION|TECHNICAL/g, 'Kết nối / kỹ thuật')
      .replace(/ISSUE|PROBLEM|ERROR/g, 'sự cố')
      .replace(/EXPERT/g, 'Chuyên gia')
      .replace(/USER|CLIENT|TAXPAYER/g, 'Khách hàng')
      .replace(/ABSENT/g, 'vắng mặt')
      .replace(/LATE/g, 'trễ giờ')
      .replace(/POOR|LOW|BAD/g, 'chưa tốt')
      .replace(/QUALITY|SERVICE/g, 'Chất lượng dịch vụ')
      .replace(/OTHER/g, 'Lý do khác')
      .replace(/_/g, ' ')
      .trim()
  }

  // Nếu người dùng nhập tiếng Việt bị BE chuyển thành IN HOA toàn bộ
  if (raw === raw.toUpperCase() && raw.length > 3) {
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
  }

  return raw
}
