import { useState, useEffect, useMemo } from 'react'
import { expertSearchConfigService } from '@/services/expertSearchConfigService'
import { expertService } from '@/services/expertService'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ConfirmDialog, NotificationDialog } from '@/components/ui/notification-dialog'
import { SectionLoading } from '@/components/ui/loading'

// Danh mục mã enum ExpertSortBy trên Backend (nhãn hiển thị được đồng bộ từ API /api/v1/experts/sort-options khi tải)
const BASE_SORT_ENUMS = [
  { value: 'Recommended', code: 0, label: 'Đề xuất ưu tiên' },
  { value: 'RatingDesc', code: 1, label: 'Đánh giá sao cao nhất' },
  { value: 'CompletedSessionsDesc', code: 5, label: 'Nhiều ca tư vấn hoàn thành nhất' },
  { value: 'FeeAsc', code: 2, label: 'Mức phí thấp nhất' },
  { value: 'FeeDesc', code: 3, label: 'Mức phí cao nhất' },
  { value: 'ExperienceDesc', code: 4, label: 'Nhiều năm kinh nghiệm nhất' },
]

const SORT_BY_CODE_MAP = BASE_SORT_ENUMS.reduce((acc, opt) => {
  acc[opt.code] = opt.value
  return acc
}, {})

const SORT_BY_LOWER_MAP = {
  recommended: 'Recommended',
  ratingdesc: 'RatingDesc',
  feeasc: 'FeeAsc',
  feedesc: 'FeeDesc',
  experiencedesc: 'ExperienceDesc',
  completedsessionsdesc: 'CompletedSessionsDesc',
  sessionsdesc: 'CompletedSessionsDesc',
}

// Ánh xạ các thuộc tính boolean của SearchableFieldsConfig từ DTO Backend
const SEARCHABLE_FIELD_META = [
  { key: 'searchInFullName', label: 'Họ và tên chuyên gia', desc: 'Tìm theo tên hiển thị' },
  { key: 'searchInJobTitle', label: 'Chức danh nghề nghiệp', desc: 'Tìm theo chức danh hành nghề' },
  { key: 'searchInCompanyName', label: 'Đơn vị công tác', desc: 'Tìm theo tên công ty hoặc tổ chức' },
  { key: 'searchInSpecializations', label: 'Lĩnh vực tư vấn', desc: 'Tìm theo tên chuyên ngành thuế' },
  { key: 'searchInBio', label: 'Giới thiệu & Kinh nghiệm', desc: 'Tìm từ khóa trong tóm tắt chuyên môn' },
  { key: 'searchInCertificates', label: 'Tên chứng chỉ hành nghề', desc: 'Tìm theo văn bằng, chứng chỉ đã xác thực' },
]

// Ánh xạ các thuộc tính tỷ trọng của RankingWeightsConfig từ DTO Backend (thang 0..1 trên BE <-> 0..100% trên UI)
const WEIGHT_FIELD_META = [
  {
    key: 'ratingWeight',
    label: 'Điểm đánh giá trung bình',
    desc: 'Mức độ hài lòng từ khách hàng',
  },
  {
    key: 'completedConsultationsWeight',
    label: 'Số ca tư vấn hoàn thành',
    desc: 'Kinh nghiệm giải quyết hồ sơ thực tế trên hệ thống',
  },
  {
    key: 'reviewsCountWeight',
    label: 'Số lượt nhận xét',
    desc: 'Độ phủ phản hồi từ người nộp thuế',
  },
  {
    key: 'slotAvailabilityWeight',
    label: 'Lịch rảnh sắp tới',
    desc: 'Ưu tiên chuyên gia có khung giờ trống sắp tới',
  },
  {
    key: 'verifiedCertificateWeight',
    label: 'Chứng chỉ đã xác thực',
    desc: 'Ưu tiên hồ sơ có văn bằng hành nghề đã thẩm định',
  },
]

function normalizeSortBy(raw) {
  if (typeof raw === 'number' && raw in SORT_BY_CODE_MAP) {
    return SORT_BY_CODE_MAP[raw]
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    const asNum = Number(trimmed)
    if (!Number.isNaN(asNum) && asNum in SORT_BY_CODE_MAP) {
      return SORT_BY_CODE_MAP[asNum]
    }
    return SORT_BY_LOWER_MAP[trimmed.toLowerCase()] || null
  }
  return null
}

function toPercent(rawWeight) {
  const num = Number(rawWeight)
  if (!Number.isFinite(num) || num < 0) return 0
  const pct = num <= 1 ? Math.round(num * 100) : Math.round(num)
  return Math.min(100, Math.max(0, pct))
}

function mapDtoToForm(configData) {
  if (!configData || typeof configData !== 'object') return null

  const weights = configData.rankingWeights || {}
  const fields = configData.searchableFields || {}

  const defaultSortBy = normalizeSortBy(configData.defaultSortBy) || BASE_SORT_ENUMS[0].value
  const rawLimit = Number(configData.topFeaturedExpertsLimit)
  const topFeaturedExpertsLimit =
    Number.isInteger(rawLimit) && rawLimit > 0 ? rawLimit : 1

  const normalizedAllowed = Array.isArray(configData.allowedSortOptions)
    ? Array.from(new Set(configData.allowedSortOptions.map(normalizeSortBy).filter(Boolean)))
    : []

  const allowedSortOptions =
    normalizedAllowed.length > 0 ? [...normalizedAllowed] : [defaultSortBy]
  if (!allowedSortOptions.includes(defaultSortBy)) {
    allowedSortOptions.unshift(defaultSortBy)
  }

  const featuredSpecializationIds = Array.isArray(configData.featuredSpecializationIds)
    ? Array.from(
        new Set(
          configData.featuredSpecializationIds
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0)
        )
      )
    : []

  return {
    ratingWeight: toPercent(weights.ratingWeight),
    completedConsultationsWeight: toPercent(weights.completedConsultationsWeight),
    reviewsCountWeight: toPercent(weights.reviewsCountWeight),
    slotAvailabilityWeight: toPercent(weights.slotAvailabilityWeight),
    verifiedCertificateWeight: toPercent(weights.verifiedCertificateWeight),
    defaultSortBy,
    topFeaturedExpertsLimit,
    requireVerifiedCertificate: Boolean(configData.requireVerifiedCertificate),
    allowedSortOptions,
    searchableFields: {
      searchInFullName: Boolean(fields.searchInFullName),
      searchInJobTitle: Boolean(fields.searchInJobTitle),
      searchInCompanyName: Boolean(fields.searchInCompanyName),
      searchInBio: Boolean(fields.searchInBio),
      searchInSpecializations: Boolean(fields.searchInSpecializations),
      searchInCertificates: Boolean(fields.searchInCertificates),
    },
    featuredSpecializationIds,
  }
}

function mapFormToDto(form) {
  const allowedSortOptions = Array.from(
    new Set([...(form.allowedSortOptions || []), form.defaultSortBy].filter(Boolean))
  )
  const parsedLimit = Math.round(Number(form.topFeaturedExpertsLimit))

  return {
    defaultSortBy: form.defaultSortBy,
    topFeaturedExpertsLimit: Number.isFinite(parsedLimit) && parsedLimit >= 1 ? parsedLimit : 1,
    requireVerifiedCertificate: Boolean(form.requireVerifiedCertificate),
    featuredSpecializationIds: (form.featuredSpecializationIds || []).map((id) => Number(id)),
    allowedSortOptions,
    searchableFields: {
      searchInFullName: Boolean(form.searchableFields.searchInFullName),
      searchInJobTitle: Boolean(form.searchableFields.searchInJobTitle),
      searchInCompanyName: Boolean(form.searchableFields.searchInCompanyName),
      searchInBio: Boolean(form.searchableFields.searchInBio),
      searchInSpecializations: Boolean(form.searchableFields.searchInSpecializations),
      searchInCertificates: Boolean(form.searchableFields.searchInCertificates),
    },
    rankingWeights: {
      ratingWeight: Number((Number(form.ratingWeight || 0) / 100).toFixed(4)),
      completedConsultationsWeight: Number(
        (Number(form.completedConsultationsWeight || 0) / 100).toFixed(4)
      ),
      reviewsCountWeight: Number((Number(form.reviewsCountWeight || 0) / 100).toFixed(4)),
      slotAvailabilityWeight: Number((Number(form.slotAvailabilityWeight || 0) / 100).toFixed(4)),
      verifiedCertificateWeight: Number(
        (Number(form.verifiedCertificateWeight || 0) / 100).toFixed(4)
      ),
    },
  }
}

export function ExpertSearchConfigTab({ onShowToast }) {
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState('')
  const [isResetting, setIsResetting] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  const [form, setForm] = useState(null)
  const [specializations, setSpecializations] = useState([])
  const [publicSortData, setPublicSortData] = useState(null)
  const [featuredExperts, setFeaturedExperts] = useState([])
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)
  const [previewKeyword, setPreviewKeyword] = useState('')
  const [previewSearchRes, setPreviewSearchRes] = useState(null)
  const [isSearchingPreview, setIsSearchingPreview] = useState(false)

  const [notice, setNotice] = useState({ open: false, type: 'info', title: '', description: '' })

  const notify = (title, message, type = 'success') => {
    if (onShowToast) {
      onShowToast(title, message, type)
    } else {
      setNotice({ open: true, type, title, description: message })
    }
  }

  // Đồng bộ nhãn sắp xếp từ API /api/v1/experts/sort-options kết hợp danh mục enum BE
  const sortOptionsCatalog = useMemo(() => {
    const apiLabelMap = {}
    if (Array.isArray(publicSortData?.options)) {
      publicSortData.options.forEach((opt) => {
        const key = normalizeSortBy(opt?.value) ?? normalizeSortBy(opt?.code)
        if (key && opt?.label) {
          apiLabelMap[key] = opt.label
        }
      })
    }
    return BASE_SORT_ENUMS.map((item) => ({
      ...item,
      label: apiLabelMap[item.value] || item.label,
    }))
  }, [publicSortData])

  const refreshLivePreview = async () => {
    setIsLoadingPreview(true)
    try {
      const [sortRes, featuredRes] = await Promise.allSettled([
        expertSearchConfigService.getPublicSortOptions(),
        expertSearchConfigService.getFeaturedExperts(),
      ])
      if (sortRes.status === 'fulfilled' && sortRes.value) {
        setPublicSortData(sortRes.value)
      }
      if (featuredRes.status === 'fulfilled' && Array.isArray(featuredRes.value)) {
        setFeaturedExperts(featuredRes.value)
      }
    } finally {
      setIsLoadingPreview(false)
    }
  }

  const loadAllFromBackend = async (showSpinner = true) => {
    if (showSpinner) {
      setIsLoading(true)
      setLoadError('')
    }
    try {
      const [configData, specsData, sortData, featuredData] = await Promise.all([
        expertSearchConfigService.getConfig(),
        expertService.getSpecializations(true).catch(() => []),
        expertSearchConfigService.getPublicSortOptions().catch(() => null),
        expertSearchConfigService.getFeaturedExperts().catch(() => []),
      ])
      const mapped = mapDtoToForm(configData)
      if (!mapped) {
        throw new Error('Dữ liệu cấu hình từ máy chủ không hợp lệ.')
      }
      setLoadError('')
      setForm(mapped)
      setSpecializations(Array.isArray(specsData) ? specsData : [])
      if (sortData) setPublicSortData(sortData)
      setFeaturedExperts(Array.isArray(featuredData) ? featuredData : [])
    } catch (err) {
      const msg = err?.message || 'Không thể tải cấu hình đề xuất chuyên gia từ máy chủ.'
      setLoadError(msg)
      notify('Lỗi tải dữ liệu', msg, 'error')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const init = async () => {
      try {
        const [configData, specsData, sortData, featuredData] = await Promise.all([
          expertSearchConfigService.getConfig(),
          expertService.getSpecializations(true).catch(() => []),
          expertSearchConfigService.getPublicSortOptions().catch(() => null),
          expertSearchConfigService.getFeaturedExperts().catch(() => []),
        ])
        if (!active) return
        const mapped = mapDtoToForm(configData)
        if (!mapped) {
          throw new Error('Dữ liệu cấu hình từ máy chủ không hợp lệ.')
        }
        setForm(mapped)
        setSpecializations(Array.isArray(specsData) ? specsData : [])
        if (sortData) setPublicSortData(sortData)
        setFeaturedExperts(Array.isArray(featuredData) ? featuredData : [])
      } catch (err) {
        if (!active) return
        const msg = err?.message || 'Không thể tải cấu hình đề xuất chuyên gia từ máy chủ.'
        setLoadError(msg)
        notify('Lỗi tải dữ liệu', msg, 'error')
      } finally {
        if (active) setIsLoading(false)
      }
    }
    init()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const totalWeight = form
    ? WEIGHT_FIELD_META.reduce((sum, w) => sum + Number(form[w.key] || 0), 0)
    : 0
  const isWeightValid = Math.abs(totalWeight - 100) <= 0.01

  const enabledSearchFieldCount = form
    ? SEARCHABLE_FIELD_META.filter((f) => form.searchableFields[f.key]).length
    : 0

  const handleAutoBalanceWeights = () => {
    if (!form || totalWeight <= 0) return
    const keys = WEIGHT_FIELD_META.map((w) => w.key)
    const factor = 100 / totalWeight
    let runningSum = 0
    const updated = {}

    keys.forEach((key, idx) => {
      if (idx === keys.length - 1) {
        updated[key] = Math.max(0, Math.round(100 - runningSum))
      } else {
        const val = Math.round(Number(form[key] || 0) * factor)
        updated[key] = val
        runningSum += val
      }
    })

    setForm((prev) => ({ ...prev, ...updated }))
  }

  const handleChangeDefaultSort = (value) => {
    setForm((prev) => {
      const nextAllowed = prev.allowedSortOptions.includes(value)
        ? prev.allowedSortOptions
        : [value, ...prev.allowedSortOptions]
      return {
        ...prev,
        defaultSortBy: value,
        allowedSortOptions: nextAllowed,
      }
    })
  }

  const toggleAllowedSortOption = (sortValue) => {
    setForm((prev) => {
      const exists = prev.allowedSortOptions.includes(sortValue)
      if (exists && sortValue === prev.defaultSortBy) {
        notify(
          'Không thể ẩn tiêu chí mặc định',
          'Tiêu chí đang được chọn làm thứ tự sắp xếp mặc định phải luôn được bật.',
          'error'
        )
        return prev
      }
      if (exists && prev.allowedSortOptions.length <= 1) {
        notify('Lưu ý', 'Cần bật ít nhất một tiêu chí sắp xếp cho người dùng.', 'error')
        return prev
      }
      const next = exists
        ? prev.allowedSortOptions.filter((v) => v !== sortValue)
        : [...prev.allowedSortOptions, sortValue]
      return { ...prev, allowedSortOptions: next }
    })
  }

  const toggleSearchField = (fieldKey) => {
    setForm((prev) => {
      const currentlyChecked = Boolean(prev.searchableFields[fieldKey])
      const activeCount = SEARCHABLE_FIELD_META.filter(
        (f) => prev.searchableFields[f.key]
      ).length
      if (currentlyChecked && activeCount <= 1) {
        notify('Lưu ý', 'Cần bật ít nhất một trường thông tin tìm kiếm.', 'error')
        return prev
      }
      return {
        ...prev,
        searchableFields: {
          ...prev.searchableFields,
          [fieldKey]: !currentlyChecked,
        },
      }
    })
  }

  const toggleFeaturedSpec = (specId) => {
    const numericId = Number(specId)
    setForm((prev) => {
      const exists = prev.featuredSpecializationIds.includes(numericId)
      const next = exists
        ? prev.featuredSpecializationIds.filter((id) => id !== numericId)
        : [...prev.featuredSpecializationIds, numericId]
      return { ...prev, featuredSpecializationIds: next }
    })
  }

  const handleSave = async () => {
    if (!form) return
    if (!isWeightValid) {
      notify(
        'Trọng số chưa hợp lệ',
        `Tổng trọng số hiện tại là ${totalWeight}%. Vui lòng điều chỉnh đúng bằng 100%.`,
        'error'
      )
      return
    }
    if (enabledSearchFieldCount === 0) {
      notify('Phạm vi tìm kiếm chưa hợp lệ', 'Cần bật ít nhất một trường dữ liệu tìm kiếm.', 'error')
      return
    }
    if (Number(form.topFeaturedExpertsLimit) < 1) {
      notify('Số lượng đề xuất chưa hợp lệ', 'Số lượng chuyên gia đề xuất phải từ 1 trở lên.', 'error')
      return
    }

    setSaveStatus('')
    setIsSaving(true)
    try {
      const payload = mapFormToDto(form)
      const updated = await expertSearchConfigService.updateConfig(payload)
      if (updated) {
        setForm(mapDtoToForm(updated))
      }
      setSaveStatus('Đã lưu cấu hình đề xuất và tìm kiếm chuyên gia.')
      await refreshLivePreview()
      if (previewKeyword.trim()) {
        await handleTestSearch(previewKeyword)
      }
    } catch (err) {
      notify('Lỗi cập nhật', err?.message || 'Không thể lưu cấu hình lúc này.', 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmReset = async () => {
    setIsResetting(true)
    try {
      const resetData = await expertSearchConfigService.resetDefaults()
      const mapped = mapDtoToForm(resetData)
      if (mapped) setForm(mapped)
      await refreshLivePreview()
      setPreviewSearchRes(null)
      setPreviewKeyword('')
      setConfirmResetOpen(false)
      notify('Đã khôi phục mặc định', 'Cấu hình đề xuất chuyên gia đã được khôi phục từ máy chủ.')
    } catch (err) {
      notify('Lỗi khôi phục', err?.message || 'Không thể khôi phục mặc định.', 'error')
    } finally {
      setIsResetting(false)
    }
  }

  const handleTestSearch = async (kwOverride) => {
    const kw = (kwOverride !== undefined ? kwOverride : previewKeyword).trim()
    setIsSearchingPreview(true)
    try {
      const res = await expertSearchConfigService.searchExperts({
        keyword: kw || undefined,
        page: 1,
        size: form?.topFeaturedExpertsLimit || undefined,
      })
      setPreviewSearchRes(res)
    } catch (err) {
      notify('Lỗi tra cứu thử', err?.message || 'Không thể kiểm tra tìm kiếm chuyên gia.', 'error')
    } finally {
      setIsSearchingPreview(false)
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-0">
          <SectionLoading title="Đang tải cấu hình đề xuất chuyên gia..." minHeight="min-h-[220px]" />
        </CardContent>
      </Card>
    )
  }

  if (!form) {
    return (
      <Card>
        <CardContent className="p-6 flex flex-col items-center gap-3 text-center">
          <p className="text-sm font-semibold text-red-600">
            {loadError || 'Không tải được cấu hình đề xuất chuyên gia.'}
          </p>
          <Button type="button" size="sm" onClick={loadAllFromBackend}>
            Tải lại từ máy chủ
          </Button>
        </CardContent>
      </Card>
    )
  }

  const activeDefaultSortLabel =
    publicSortData?.options?.find((o) => o.isDefault)?.label ||
    sortOptionsCatalog.find((o) => o.value === form.defaultSortBy)?.label ||
    form.defaultSortBy

  const featuredSpecObjects = specializations.filter((s) =>
    form.featuredSpecializationIds.includes(Number(s.id))
  )

  return (
    <div className="flex flex-col gap-4">
      {saveStatus && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {saveStatus}
          <button type="button" onClick={() => setSaveStatus('')} className="cursor-pointer font-semibold">Đóng</button>
        </div>
      )}
      {/* Thanh điều khiển chính */}
      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-sm font-bold text-on-surface">
              Quy tắc đề xuất &amp; Tìm kiếm chuyên gia
            </h3>
            <p className="text-xs text-on-surface-variant">
              Thiết lập trọng số xếp hạng đề xuất, số lượng chuyên gia nổi bật, thứ tự sắp xếp mặc định và phạm vi tìm kiếm đồng bộ trực tiếp với ứng dụng di động.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmResetOpen(true)}
              disabled={isResetting || isSaving}
            >
              Khôi phục mặc định
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isSaving || !isWeightValid}
            >
              {isSaving ? 'Đang lưu...' : 'Lưu cấu hình'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* CỘT TRÁI: TRỌNG SỐ XẾP HẠNG ĐỀ XUẤT */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <CardHeader className="pb-3 border-b border-outline-variant/30">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold text-on-surface">
                    Trọng số thuật toán đề xuất
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Tổng tỷ trọng của các tiêu chí phải bằng 100%
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={isWeightValid ? 'secondary' : 'destructive'} className="tabular-nums">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isWeightValid ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    />
                    Tổng: {totalWeight}% / 100%
                  </Badge>
                  {!isWeightValid && totalWeight > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAutoBalanceWeights}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      Tự cân bằng
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4 flex flex-col gap-3">
              <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden flex">
                <div
                  style={{ width: `${Math.min(100, totalWeight)}%` }}
                  className={`h-full transition-all duration-300 ${
                    isWeightValid ? 'bg-primary' : 'bg-red-600'
                  }`}
                />
              </div>

              <div className="flex flex-col divide-y divide-outline-variant/30">
                {WEIGHT_FIELD_META.map((w) => {
                  const val = Number(form[w.key] || 0)
                  return (
                    <div key={w.key} className="py-3 first:pt-1 last:pb-0 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-on-surface">{w.label}</p>
                          <p className="text-[11px] text-on-surface-variant">{w.desc}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={val}
                            aria-label={w.label}
                            onChange={(e) =>
                              setForm((prev) => ({
                                ...prev,
                                [w.key]: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                              }))
                            }
                            className="w-14 h-8 text-center rounded-md border border-outline-variant/60 bg-surface-container-lowest font-semibold text-xs text-on-surface tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
                          />
                          <span className="text-xs font-medium text-on-surface-variant">%</span>
                        </div>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={val}
                        aria-label={`Thanh trượt ${w.label}`}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            [w.key]: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-primary cursor-pointer h-1.5 bg-surface-container-high rounded-lg"
                      />
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </div>

          <CardFooter className="pt-3 border-t border-outline-variant/30 text-[11px] text-on-surface-variant justify-between">
            <span>
              Trọng số được áp dụng trực tiếp khi xếp hạng chuyên gia đề xuất trên hệ thống.
            </span>
          </CardFooter>
        </Card>

        {/* CỘT PHẢI: SẮP XẾP, SỐ LƯỢNG ĐỀ XUẤT, ĐIỀU KIỆN HIỂN THỊ & PHẠM VI TÌM KIẾM */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3 border-b border-outline-variant/30">
              <CardTitle className="text-sm font-bold text-on-surface">
                Sắp xếp mặc định &amp; Giới hạn đề xuất
              </CardTitle>
              <CardDescription className="text-xs">
                Quy định số lượng chuyên gia nổi bật, thứ tự xếp hạng mặc định và tùy chọn sắp xếp trên ứng dụng
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs font-semibold">Thứ tự sắp xếp mặc định</Label>
                <Select value={form.defaultSortBy} onValueChange={handleChangeDefaultSort}>
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue placeholder="Chọn tiêu chí sắp xếp" />
                  </SelectTrigger>
                  <SelectContent>
                    {sortOptionsCatalog.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Số lượng chuyên gia đề xuất nổi bật
                  </Label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={form.topFeaturedExpertsLimit}
                    aria-label="Số lượng chuyên gia đề xuất nổi bật"
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        topFeaturedExpertsLimit: Math.min(
                          50,
                          Math.max(1, Number(e.target.value) || 1)
                        ),
                      }))
                    }
                    className="w-16 h-8 text-center rounded-md border border-outline-variant/60 bg-surface-container-lowest font-semibold text-xs text-on-surface tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-outline-variant/40 bg-surface-container-low/40 cursor-pointer">
                <Checkbox
                  checked={form.requireVerifiedCertificate}
                  onCheckedChange={(checked) =>
                    setForm((prev) => ({
                      ...prev,
                      requireVerifiedCertificate: Boolean(checked),
                    }))
                  }
                  className="mt-0.5"
                />
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-on-surface">
                    Bắt buộc có chứng chỉ hành nghề đã xác thực
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    Chỉ hiển thị chuyên gia có ít nhất 1 chứng chỉ đã được thẩm định hợp lệ
                  </span>
                </div>
              </label>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-outline-variant/30">
                <Label className="text-xs font-semibold">
                  Các tùy chọn sắp xếp hiển thị cho người dùng
                </Label>
                <p className="text-[11px] text-on-surface-variant">
                  Người dùng chỉ chọn được các tiêu chí được bật trong bộ lọc sắp xếp.
                </p>
                <div className="flex flex-col gap-1.5 mt-1">
                  {sortOptionsCatalog.map((opt) => {
                    const checked = form.allowedSortOptions.includes(opt.value)
                    const isDefault = opt.value === form.defaultSortBy
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-outline-variant bg-surface-container-low/70'
                            : 'border-outline-variant/40 bg-surface-container-lowest opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleAllowedSortOption(opt.value)}
                          />
                          <span className="font-medium text-on-surface">{opt.label}</span>
                        </div>
                        {isDefault && (
                          <Badge variant="secondary" className="text-[10px]">
                            Mặc định
                          </Badge>
                        )}
                      </label>
                    )
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Phạm vi tìm kiếm & Lĩnh vực ưu tiên */}
          <Card>
            <CardHeader className="pb-3 border-b border-outline-variant/30">
              <CardTitle className="text-sm font-bold text-on-surface">
                Phạm vi tìm kiếm &amp; Lĩnh vực ưu tiên
              </CardTitle>
              <CardDescription className="text-xs">
                Các trường dữ liệu được quét khi người dùng nhập từ khóa
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                {SEARCHABLE_FIELD_META.map((f) => {
                  const checked = Boolean(form.searchableFields[f.key])
                  return (
                    <label
                      key={f.key}
                      className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-outline-variant bg-surface-container-low/70'
                          : 'border-outline-variant/40 bg-surface-container-lowest opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleSearchField(f.key)}
                        />
                        <div className="flex flex-col">
                          <span className="font-semibold text-on-surface">{f.label}</span>
                          <span className="text-[11px] text-on-surface-variant">{f.desc}</span>
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>

              {specializations.length > 0 && (
                <div className="flex flex-col gap-2 pt-3 border-t border-outline-variant/30">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Lĩnh vực ưu tiên đề xuất</Label>
                    {form.featuredSpecializationIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, featuredSpecializationIds: [] }))}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Bỏ lọc ({form.featuredSpecializationIds.length})
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Chuyên gia thuộc các lĩnh vực được chọn sẽ được cộng điểm ưu tiên trong thuật toán xếp hạng đề xuất.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {specializations.map((spec) => {
                      const active = form.featuredSpecializationIds.includes(Number(spec.id))
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          onClick={() => toggleFeaturedSpec(spec.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-primary text-on-primary border-primary'
                              : 'bg-surface-container-lowest text-on-surface border-outline-variant/60 hover:bg-surface-container-low'
                          }`}
                        >
                          {spec.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* KHỐI ĐỀ XUẤT & TRA CỨU THỬ TRỰC TIẾP TỪ API BACKEND (/api/v1/experts/featured & /api/v1/experts) */}
      <Card>
        <CardHeader className="pb-3 border-b border-outline-variant/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold text-on-surface">
                Xem trước kết quả đề xuất &amp; tìm kiếm đang áp dụng
              </CardTitle>
              <CardDescription className="text-xs">
                Hiển thị danh sách chuyên gia và thứ tự xếp hạng thực tế theo cấu hình đã lưu
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingPreview}
              onClick={refreshLivePreview}
              className="h-8 text-xs shrink-0"
            >
              {isLoadingPreview ? 'Đang tải...' : 'Làm mới kết quả'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
            <span>
              Tiêu chí sắp xếp đang kích hoạt:{' '}
              <strong className="text-on-surface">{activeDefaultSortLabel}</strong>
            </span>
            <span>·</span>
            <span>
              Số tùy chọn cho phép:{' '}
              <strong className="text-on-surface">
                {(publicSortData?.options || []).length || form.allowedSortOptions.length}
              </strong>
            </span>
            {featuredSpecObjects.length > 0 && (
              <>
                <span>·</span>
                <span>Lĩnh vực ưu tiên:</span>
                {featuredSpecObjects.map((s) => (
                  <Badge key={s.id} variant="secondary" className="text-[11px]">
                    {s.name}
                  </Badge>
                ))}
              </>
            )}
          </div>

          {/* Ô kiểm tra nhanh tìm kiếm theo phạm vi SearchableFields */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleTestSearch()
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={previewKeyword}
              onChange={(e) => setPreviewKeyword(e.target.value)}
              placeholder="Nhập từ khóa để kiểm tra kết quả tìm kiếm & đề xuất theo cấu hình đã lưu..."
              className="flex-1 h-9 px-3 rounded-md border border-outline-variant/60 bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <Button type="submit" size="sm" variant="outline" disabled={isSearchingPreview}>
              {isSearchingPreview ? 'Đang tìm...' : 'Kiểm tra tìm kiếm'}
            </Button>
            {previewSearchRes && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPreviewKeyword('')
                  setPreviewSearchRes(null)
                }}
              >
                Xem Top đề xuất
              </Button>
            )}
          </form>

          {previewSearchRes ? (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">
                Kết quả tìm kiếm ({previewSearchRes.pagination?.totalItems ?? (previewSearchRes.items || []).length} chuyên gia)
              </span>
              {Array.isArray(previewSearchRes.items) && previewSearchRes.items.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {previewSearchRes.items.map((exp, idx) => (
                    <div
                      key={exp.id || idx}
                      className="p-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-on-surface truncate">{exp.fullName}</p>
                        <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                          {exp.jobTitle}
                          {exp.companyName ? ` · ${exp.companyName}` : ''}
                        </p>
                      </div>
                      <span className="inline-block px-2 py-0.5 rounded bg-primary/10 text-primary font-bold text-[11px] tabular-nums shrink-0">
                        {Number(exp.rankingScore || 0).toFixed(1)} điểm
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs text-on-surface">
                  <p className="font-medium">
                    {previewSearchRes.suggestion?.message || 'Không có kết quả phù hợp.'}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">
                Danh sách chuyên gia đề xuất nổi bật hiện tại ({featuredExperts.length} chuyên gia)
              </span>
              {featuredExperts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {featuredExperts.map((exp, idx) => (
                    <div
                      key={exp.id || idx}
                      className="p-3 rounded-lg border border-outline-variant/50 bg-surface-container-lowest flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 tabular-nums">
                            #{idx + 1}
                          </Badge>
                          <p className="text-xs font-bold text-on-surface truncate">
                            {exp.fullName}
                          </p>
                        </div>
                        <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                          {exp.jobTitle}
                          {exp.companyName ? ` · ${exp.companyName}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-on-surface-variant">
                          <span>
                            ★ {Number(exp.rating || 0) > 0 ? Number(exp.rating).toFixed(1) : 'Chưa có'} (
                            {exp.totalReviews || 0})
                          </span>
                          <span>· {exp.completedConsultationsCount || 0} ca</span>
                          <span>· {exp.verifiedCertificateCount || 0} chứng chỉ</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded bg-primary/10 text-primary font-bold text-[11px] tabular-nums">
                          {Number(exp.rankingScore || 0).toFixed(1)} điểm
                        </span>
                        <p className="text-[11px] font-semibold text-emerald-700 mt-1 tabular-nums">
                          {Number(exp.startingFee || 0).toLocaleString('vi-VN')} đ
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant py-2">
                  Chưa có hồ sơ chuyên gia đang hoạt động thỏa điều kiện đề xuất.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Khôi phục cấu hình mặc định"
        description="Đưa toàn bộ trọng số xếp hạng, giới hạn đề xuất, thứ tự mặc định và phạm vi tìm kiếm chuyên gia về mức mặc định trên máy chủ?"
        confirmLabel={isResetting ? 'Đang khôi phục...' : 'Khôi phục'}
        onConfirm={handleConfirmReset}
      />

      <NotificationDialog
        open={notice.open}
        onOpenChange={(open) => setNotice((prev) => ({ ...prev, open }))}
        type={notice.type}
        title={notice.title}
        description={notice.description}
      />
    </div>
  )
}
