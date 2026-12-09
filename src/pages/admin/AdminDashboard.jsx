import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { AdminLayout } from '@/layouts/AdminLayout'
import { TaxDocumentUploadPage } from './TaxDocumentUploadPage'
import { TaxRuleReviewPage } from './TaxRuleReviewPage'
import { AdminProfileSettings } from './AdminProfileSettings'
import { AdminSystemSettingsPage } from './AdminSystemSettingsPage'
import { AdminDependentRulesPage } from './AdminDependentRulesPage'
import { AdminDependentCatalogPage } from './AdminDependentCatalogPage'
import { AdminTaxParametersPage } from './AdminTaxParametersPage'
import { AdminApprovalHistoryPage } from './AdminApprovalHistoryPage'
import { AdminExpertManagementPage, AdminSystemFundPage } from './AdminExpertManagementPage'
import { AdminSubscriptionPlansPage } from './AdminSubscriptionPlansPage'
import { AdminRolePermissionsPage } from './AdminRolePermissionsPage'
import { AdminOverviewPage } from './AdminOverviewPage'
import { taxRuleService } from '@/services/taxRuleService'

export function AdminDashboard({ onLogout }) {
  const { section = 'boc-tach-van-ban-ai', id: routeId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const activeRuleSetId =
    routeId ||
    searchParams.get('id') ||
    searchParams.get('ruleSetId') ||
    ''

  // Dữ liệu bóc tách chỉ lưu trong React State của phiên làm việc, không lưu bộ nhớ tạm Client
  const [extractedData, setExtractedData] = useState(() => {
    // Dọn sạch các key bộ nhớ tạm cũ nếu còn lưu trên trình duyệt
    try {
      sessionStorage.removeItem('taxkeep_extracted_data')
      localStorage.removeItem('taxkeepvn_uploaded_documents')
      localStorage.removeItem('taxkeepvn_approved_rulesets')
    } catch {
      // Bỏ qua
    }
    return null
  })

  // Ghi nhớ mã bộ quy tắc thuế đang làm việc trong phiên (In-Memory React State)
  const [lastRuleSetId, setLastRuleSetId] = useState(activeRuleSetId || null)
  // Danh sách các bộ quy tắc đã lưu trữ trên cơ sở dữ liệu hệ thống
  const [savedRuleSets, setSavedRuleSets] = useState([])

  const currentRoute = section

  // Tải danh sách bộ quy tắc từ CSDL để thiết lập mã bộ quy tắc ban đầu (với kỹ thuật debounce chống gọi trùng)
  useEffect(() => {
    let isMounted = true
    const timer = setTimeout(() => {
      taxRuleService
        .getAllRuleSets()
        .then((res) => {
          if (!isMounted) return
          const list = Array.isArray(res) ? res : (res?.data || [])
          setSavedRuleSets(list)
          if (!lastRuleSetId && list.length > 0) {
            const activeSet =
              list.find((s) => String(s.status).toUpperCase() === 'ACTIVE') || list[0]
            if (activeSet?.ruleSetId) {
              setLastRuleSetId(activeSet.ruleSetId)
            }
          }
        })
        .catch(() => {
          // Bỏ qua lỗi tải danh mục phụ
        })
    }, 100)

    return () => {
      isMounted = false
      clearTimeout(timer)
    }
  }, [])

  // Đồng bộ ID từ URL hoặc tự động khôi phục URL kèm ?id= khi chuyển lại tab Quy tắc thuế
  useEffect(() => {
    const queryId =
      routeId ||
      searchParams.get('id') ||
      searchParams.get('ruleSetId')
    if (queryId && queryId !== lastRuleSetId) {
      setLastRuleSetId(queryId)
    } else if (currentRoute === 'quy-tac-thue' && !queryId) {
      const idToUse =
        lastRuleSetId ||
        extractedData?.ruleSetId ||
        extractedData?.taxRuleSet?.ruleSetId ||
        extractedData?.id ||
        savedRuleSets.find((s) => String(s.status).toUpperCase() === 'ACTIVE')?.ruleSetId ||
        savedRuleSets[0]?.ruleSetId
      if (idToUse && idToUse !== 'current') {
        navigate(`/admin/quy-tac-thue?id=${idToUse}`, { replace: true })
      }
    }
  }, [currentRoute, searchParams, routeId, lastRuleSetId, extractedData, savedRuleSets, navigate])

  // Danh sách tài liệu: Kết hợp phiên làm việc và tài liệu đã lưu trên CSDL
  const recentDocs = [
    ...(extractedData
      ? [
          {
            id:
              extractedData.ruleSetId ||
              extractedData.taxRuleSet?.ruleSetId ||
              lastRuleSetId ||
              'current',
            name:
              extractedData.taxRuleSet?.name ||
              (extractedData.taxRuleSet?.taxYear
                ? `Quy tắc thuế năm ${extractedData.taxRuleSet.taxYear}`
                : 'Văn bản thuế'),
            taxYear: extractedData.taxRuleSet?.taxYear || '—',
            rulesCount: extractedData.taxRules?.length || 'Đầy đủ',
            status: extractedData.status || extractedData.taxRuleSet?.status || 'Draft',
            extractedData: extractedData,
          },
        ]
      : []),
    ...savedRuleSets
      .filter(
        (s) =>
          s.ruleSetId !== (extractedData?.ruleSetId || extractedData?.taxRuleSet?.ruleSetId)
      )
      .map((s) => ({
        id: s.ruleSetId,
        ruleSetId: s.ruleSetId,
        name: s.name || `Quy tắc thuế năm ${s.taxYear}`,
        taxYear: s.taxYear || '—',
        rulesCount: 'Đầy đủ',
        status: s.status || 'Active',
      })),
  ]

  const handleUploadSuccess = (data) => {
    setExtractedData(data)
    const targetId = data?.ruleSetId || data?.taxRuleSet?.ruleSetId || data?.id
    if (targetId) {
      setLastRuleSetId(targetId)
      navigate(`/admin/quy-tac-thue?id=${targetId}`)
    } else {
      navigate('/admin/quy-tac-thue')
    }
  }

  const handleApproveSuccess = (updatedData) => {
    setExtractedData(updatedData)
    const targetId = updatedData?.ruleSetId || updatedData?.taxRuleSet?.ruleSetId || updatedData?.id
    if (targetId) {
      setLastRuleSetId(targetId)
      setSavedRuleSets((prev) =>
        prev.map((s) => (s.ruleSetId === targetId ? { ...s, status: 'Active' } : s))
      )
    }
  }

  // Đồng bộ dữ liệu chi tiết khi TaxRuleReviewPage tải từ API GET /api/v1/admin/tax-rules/{id}
  const handleDataLoaded = useCallback((data) => {
    if (!data) return
    setExtractedData((prev) => (prev === data ? prev : data))
    const id = data.ruleSetId || data.taxRuleSet?.ruleSetId || data.id
    if (id) {
      setLastRuleSetId((prevId) => (prevId === id ? prevId : id))
    }
  }, [])

  // Điều hướng thông minh: Giữ nguyên mã bộ quy tắc khi chuyển giữa các tab sidebar
  const handleNavigation = (route) => {
    if (route === 'quy-tac-thue') {
      const idToUse =
        activeRuleSetId ||
        lastRuleSetId ||
        extractedData?.ruleSetId ||
        extractedData?.taxRuleSet?.ruleSetId ||
        extractedData?.id ||
        savedRuleSets.find((s) => String(s.status).toUpperCase() === 'ACTIVE')?.ruleSetId ||
        savedRuleSets[0]?.ruleSetId ||
        (recentDocs[0]?.id !== 'current' ? recentDocs[0]?.id : null)
      if (idToUse) {
        navigate(`/admin/quy-tac-thue?id=${idToUse}`)
        return
      }
    }
    navigate(`/admin/${route}`)
  }

  // Tự động điều hướng các route trực tiếp của AI sang tab tương ứng trong Cấu hình hệ thống
  useEffect(() => {
    if (currentRoute === 'ai-keys') {
      navigate('/admin/cai-dat?tab=ai-keys', { replace: true })
    } else if (
      currentRoute === 'ai-prompts' ||
      currentRoute === 'prompt-ai' ||
      currentRoute === 'prompt-templates'
    ) {
      navigate('/admin/cai-dat?tab=ai-prompts', { replace: true })
    }
  }, [currentRoute, navigate])

  const breadcrumbTitle =
    currentRoute === 'boc-tach-van-ban-ai'
      ? 'Tải lên & Trích xuất AI'
      : currentRoute === 'quy-tac-thue'
      ? 'Thẩm định & Phê duyệt'
      : currentRoute === 'van-ban-quy-pham'
      ? 'Quy tắc hồ sơ'
      : currentRoute === 'nhom-quan-he-npt'
      ? 'Nhóm & quan hệ NPT'
      : currentRoute === 'lich-su-phe-duyet' || currentRoute === 'lich-su' || currentRoute === 'lich-su-duyet'
      ? 'Lịch sử phê duyệt'
      : currentRoute === 'cai-dat'
      ? (searchParams.get('tab') === 'ai-keys'
          ? 'Quản lý khóa kết nối dịch vụ'
          : searchParams.get('tab') === 'ai-prompts'
          ? 'Quản trị mẫu chỉ dẫn nghiệp vụ'
          : 'Cấu hình hệ thống')
      : currentRoute === 'tham-so-thue'
      ? 'Tham số thuế TNCN'
      : currentRoute === 'ai-keys'
      ? 'Quản lý khóa kết nối dịch vụ'
      : currentRoute === 'ai-prompts' || currentRoute === 'prompt-ai' || currentRoute === 'prompt-templates'
      ? 'Quản trị mẫu chỉ dẫn nghiệp vụ'
      : currentRoute === 'ho-so'
      ? 'Hồ sơ cá nhân & Bảo mật'
      : currentRoute === 'quan-ly-chuyen-gia'
      ? 'Quản lý Chuyên gia Tư vấn'
      : currentRoute === 'quy-he-thong'
      ? 'Quỹ hệ thống'
      : currentRoute === 'goi-dich-vu'
      ? 'Gói dịch vụ'
      : currentRoute === 'phan-quyen'
      ? 'Phân quyền hệ thống'
      : 'Tổng quan hệ thống'

  return (
    <AdminLayout
      currentRoute={currentRoute}
      onNavigate={handleNavigation}
      breadcrumbTitle={breadcrumbTitle}
      onLogout={onLogout}
    >
      {/* Route 1: Tải lên và bóc tách AI */}
      {currentRoute === 'boc-tach-van-ban-ai' && (
        <TaxDocumentUploadPage
          onUploadSuccess={handleUploadSuccess}
          onCancel={() => handleNavigation('quy-tac-thue')}
        />
      )}

      {/* Route 2: Thẩm định và phê duyệt quy tắc thuế */}
      {currentRoute === 'quy-tac-thue' && (
        <TaxRuleReviewPage
          extractedData={extractedData}
          ruleSetId={activeRuleSetId || lastRuleSetId}
          onBackToUpload={() => navigate('/admin/boc-tach-van-ban-ai')}
          onApproveSuccess={handleApproveSuccess}
          onDataLoaded={handleDataLoaded}
        />
      )}

      {/* Route 3: Văn bản quy phạm & Quy tắc hồ sơ NPT */}
      {currentRoute === 'van-ban-quy-pham' && (
        <AdminDependentRulesPage />
      )}

      {/* Route 3b: Danh mục nhóm & quan hệ người phụ thuộc */}
      {currentRoute === 'nhom-quan-he-npt' && (
        <AdminDependentCatalogPage />
      )}

      {/* Route 4: Cấu hình hệ thống */}
      {currentRoute === 'cai-dat' && (
        <AdminSystemSettingsPage />
      )}

      {/* Route: Tham số thuế TNCN (bộ API /api/v1/system-configs) */}
      {currentRoute === 'tham-so-thue' && (
        <AdminTaxParametersPage />
      )}

      {/* Route 5: Hồ sơ cá nhân & Đổi mật khẩu (từ submenu avatar góc dưới màn hình) */}
      {currentRoute === 'ho-so' && (
        <AdminProfileSettings />
      )}

      {/* Route 5: Lịch sử phê duyệt & Lưu trữ văn bản quy phạm */}
      {(currentRoute === 'lich-su-phe-duyet' || currentRoute === 'lich-su' || currentRoute === 'lich-su-duyet') && (
        <AdminApprovalHistoryPage
          initialYear={searchParams.get('year') || searchParams.get('taxYear')}
          onNavigateToReview={(ruleSetId) => {
            if (ruleSetId) {
              navigate(`/admin/quy-tac-thue?id=${ruleSetId}`)
            } else {
              navigate('/admin/quy-tac-thue')
            }
          }}
        />
      )}

      {/* Route 7: Quản lý chuyên gia tư vấn thuế */}
      {currentRoute === 'quan-ly-chuyen-gia' && (
        <AdminExpertManagementPage />
      )}

      {/* Route 7b: Quỹ hệ thống (Quỹ & Doanh thu sàn + Lệnh rút tiền) */}
      {currentRoute === 'quy-he-thong' && (
        <AdminSystemFundPage />
      )}

      {/* Route 8: Gói dịch vụ (giá, hạn mức, quyền lợi) */}
      {currentRoute === 'goi-dich-vu' && (
        <AdminSubscriptionPlansPage />
      )}

      {/* Route 9: Phân quyền vai trò & danh mục quyền */}
      {currentRoute === 'phan-quyen' && (
        <AdminRolePermissionsPage />
      )}

      {/* Route 6: Tổng quan hệ thống */}
      {currentRoute === 'tong-quan' && <AdminOverviewPage />}

      {/* Fallback cho các mục đang phát triển */}
      {currentRoute !== 'boc-tach-van-ban-ai' &&
        currentRoute !== 'quy-tac-thue' &&
        currentRoute !== 'van-ban-quy-pham' &&
        currentRoute !== 'nhom-quan-he-npt' &&
        currentRoute !== 'cai-dat' &&
        currentRoute !== 'tham-so-thue' &&
        currentRoute !== 'ho-so' &&
        currentRoute !== 'lich-su-phe-duyet' &&
        currentRoute !== 'lich-su' &&
        currentRoute !== 'lich-su-duyet' &&
        currentRoute !== 'tong-quan' &&
        currentRoute !== 'quan-ly-chuyen-gia' &&
        currentRoute !== 'quy-he-thong' &&
        currentRoute !== 'goi-dich-vu' &&
        currentRoute !== 'phan-quyen' && (
          <div className="p-space-xl flex flex-col items-center justify-center min-h-[60vh] text-center gap-space-md">
            <div className="w-16 h-16 rounded-full bg-secondary-container/40 flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined text-[36px]">construction</span>
            </div>
            <h2 className="font-headline-md text-headline-md font-bold text-on-surface">
              Tính năng đang hoàn thiện
            </h2>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-md">
              Chuyên mục <strong className="text-primary font-semibold">{breadcrumbTitle}</strong> đang được đồng bộ với Cơ sở dữ liệu quốc gia. Vui lòng sử dụng tính năng bóc tách AI hoặc quản lý quy tắc thuế.
            </p>
            <button
              onClick={() => navigate('/admin/boc-tach-van-ban-ai')}
              className="px-space-lg py-2 rounded-lg bg-primary text-on-primary font-title-sm text-title-sm font-semibold hover:bg-primary-container transition-all cursor-pointer"
            >
              Quay lại Tải lên văn bản thuế
            </button>
          </div>
        )}
    </AdminLayout>
  )
}
