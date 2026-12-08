import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1280, height: 800 } })

const ok = (data) => ({ success: true, data })

test.beforeEach(async ({ page, baseURL }) => {
  const appOrigin = new URL(baseURL).origin
  await page.addInitScript((origin) => {
    if (window.location.origin !== origin) return
    localStorage.setItem('taxkeep_token', `test.${btoa('{}')}.test`)
    localStorage.setItem('taxkeep_user', JSON.stringify({ userId: 'fixture-admin', userRole: 'Admin' }))
  }, appOrigin)
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ai/api/')) {
      return route.fulfill({ json: [] })
    }
    return url.origin === appOrigin ? route.continue() : route.abort()
  })
})

for (const hasTaskId of [true, false]) {
  test(`uploads a PDF through the versioned Gateway route and ${hasTaskId ? 'accepts a task ID' : 'reports a missing task ID'}`, async ({ page }) => {
    await page.route('**/hubs/tax-ai/negotiate**', (route) => {
      expect(new URL(route.request().url()).origin).toBe(new URL(page.url()).origin)
      return route.fulfill({ status: 503, json: {} })
    })
    await page.route('**/api/v1/admin/url-rules?**', (route) => {
      expect(new URL(route.request().url()).searchParams.get('activeOnly')).toBe('true')
      return route.fulfill({ json: [{ id: 'source', domain: 'example.gov.vn', isActive: true }] })
    })
    await page.route('**/api/v1/admin/tax-rules/upload', (route) => route.fulfill({
      status: 202,
      json: hasTaskId ? { taskId: 'fixture-extraction-task' } : { message: 'Đã tiếp nhận.' },
    }))

    await page.goto('/admin/boc-tach-van-ban-ai')
    await page.locator('#taxYearInput').fill('2026')
    await page.locator('#fileNameInput').fill('Văn bản kiểm thử')
    await page.locator('#sourceUrlInput').fill('https://example.gov.vn/van-ban.pdf')
    await page.locator('input[type=file]').setInputFiles({
      name: 'tax-rule.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n'),
    })

    const upload = page.waitForRequest((request) =>
      request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/admin/tax-rules/upload'
    )
    await page.getByRole('button', { name: /Tải lên & Bóc tách bằng AI/ }).click()
    const request = await upload
    expect(new URL(request.url()).origin).toBe(new URL(page.url()).origin)
    expect(request.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/i)
    expect(request.postData()).toContain('name="File"; filename="tax-rule.pdf"')
    expect(request.postData()).toContain('name="TaxYear"\r\n\r\n2026')
    expect(request.postData()).toContain('name="Name"\r\n\r\nVăn bản kiểm thử')
    expect(request.postData()).toContain('name="SourceUrl"\r\n\r\nhttps://example.gov.vn/van-ban.pdf')

    if (hasTaskId) {
      await expect(page.getByText('Đang tiếp nhận và xếp hàng xử lý...')).toBeVisible()
    } else {
      await expect(page.getByText(/Máy chủ không trả về mã tác vụ bóc tách/).first()).toBeVisible()
      await expect(page.getByRole('button', { name: /Tải lên & Bóc tách bằng AI/ })).toBeEnabled()
    }
  })
}

test('shows the true threshold count and keeps both add buttons inside a 1280px viewport', async ({ page }) => {
  await page.route('**/api/admin/system-configs?**', (route) => route.fulfill({ json: [
    { config_key: 'AI_CONFIDENCE_THRESHOLD', config_value: '0.82', is_active: true, is_deleted: false },
    { config_key: 'THRESHOLD_ARCHIVED', config_value: '0.74', is_active: false, is_deleted: true },
  ] }))
  await page.goto('/admin/cai-dat')
  await expect(page.getByRole('button', { name: 'Tất cả (2)', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tạm lưu trữ (1)', exact: true })).toBeVisible()

  const addThreshold = page.getByRole('button', { name: /Thêm tiêu chuẩn xét duyệt/ }).first()
  await expect(addThreshold).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: /Khóa kết nối dịch vụ/ }).click()
  await expect(page.getByRole('button', { name: /Thêm khóa kết nối mới/ })).toBeInViewport({ ratio: 1 })
})

test('hides soft-deleted sources after reload while preserving paused sources and handling a stale delete', async ({ page }) => {
  const rules = [
    { id: 'current', name: 'Nguồn sắp xóa', domain: 'current.example', isActive: true },
    { id: 'paused', name: 'Nguồn tạm dừng', domain: 'paused.example', isActive: false },
    { id: 'stale', name: 'Nguồn đã bị xóa', domain: 'stale.example', isActive: true },
  ]
  const deleted = new Set()
  await page.route('**/api/v1/admin/url-rules**', async (route) => {
    const suffix = new URL(route.request().url()).pathname.split('/').at(-1)
    if (suffix === 'url-rules') return route.fulfill({ json: rules })
    if (deleted.has(suffix)) return route.fulfill({ status: 404, json: { detail: 'Không tìm thấy quy tắc URL.' } })
    const rule = rules.find((item) => item.id === suffix)
    if (route.request().method() === 'DELETE') {
      deleted.add(suffix)
      rule.isActive = false
      return route.fulfill({ json: { message: 'Đã xóa.' } })
    }
    return route.fulfill({ json: rule })
  })
  await page.goto('/admin/cai-dat?tab=domains')
  const deleteSource = async (domain) => {
    await page.getByRole('row', { name: new RegExp(domain) }).getByTitle('Xóa tên miền').click()
    await page.getByRole('dialog', { name: /Xác nhận xóa/ }).getByRole('button', { name: /Xác nhận xóa/ }).click()
  }

  await deleteSource('current.example')
  await expect(page.getByRole('row', { name: /current\.example/ })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('row', { name: /paused\.example/ })).toContainText('Tạm dừng')
  await expect(page.getByRole('row', { name: /current\.example/ })).toHaveCount(0)
  deleted.add('stale')
  rules.find((rule) => rule.id === 'stale').isActive = false
  await deleteSource('stale.example')
  await expect(page.getByRole('alert')).toContainText('Nguồn văn bản này không còn trong danh mục.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('creates a specialization with the required code', async ({ page }) => {
  const items = []
  await page.route('**/api/v1/specializations**', async (route) => {
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON()
      expect(payload).toMatchObject({ code: 'TAX_REVIEW', name: 'Tư vấn hồ sơ thuế', isActive: true })
      const created = { id: 1, ...payload }
      items.push(created)
      return route.fulfill({ status: 201, json: ok(created) })
    }
    return route.fulfill({ json: ok(items) })
  })
  await page.goto('/admin/quan-ly-chuyen-gia')
  await page.getByRole('tab', { name: 'Lĩnh vực tư vấn' }).click()
  await page.getByRole('button', { name: /Thêm lĩnh vực/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/Tên lĩnh vực/).fill('Tư vấn hồ sơ thuế')
  await dialog.getByLabel(/Mã lĩnh vực/).fill('tax_review')
  await dialog.getByRole('button', { name: 'Lưu thông tin' }).click()
  await expect(page.getByText('Lĩnh vực tư vấn mới đã được tạo.')).toBeVisible()
  await expect(page.getByRole('row', { name: /Tư vấn hồ sơ thuế/ })).toBeVisible()
})

test('blocks blank policy values and saves room opening minutes without a frontend cap', async ({ page }) => {
  const policy = {
    bookingSlotHoldMinutes: 10, bookingMinLeadTimeHours: 4, expertConfirmTimeoutHours: 2,
    platformCommissionRatePercent: 20, sessionOpenBeforeMinutes: 10, sessionNoShowMinutes: 15,
    ratingWindowDays: 7, escrowCooldownHours: 24, cancelFullRefundHours: 24, cancelPartialRefundHours: 4,
    cancelPartialRefundPercent: 50, expertMaxDailySlots: 6, expertMinWithdrawalVnd: 500000,
    expertLateCancelHours: 12, expertLateCancelPenaltyVnd: 100000, disputeWindowHours: 24, disputeExpertReplyHours: 24,
  }
  const saves = []
  await page.route('**/api/v1/admin/platform-policy', (route) => {
    if (route.request().method() === 'PUT') saves.push(route.request().postDataJSON())
    return route.fulfill({ json: ok(policy) })
  })
  await page.goto('/admin/quan-ly-chuyen-gia')
  await page.getByRole('tab', { name: 'Chính sách vận hành' }).click()
  const commission = page.getByLabel('Tỷ lệ phí dịch vụ sàn (%)')
  await expect(commission).toHaveValue('20')
  await commission.fill('')
  await page.getByRole('button', { name: 'Lưu chính sách' }).click()
  expect(await commission.evaluate((input) => input.validity.valueMissing)).toBe(true)
  expect(saves).toHaveLength(0)
  await commission.fill('0')
  const roomOpening = page.getByLabel('Mở phòng trước giờ hẹn (phút)')
  expect(await roomOpening.getAttribute('max')).toBeNull()
  await roomOpening.fill('180')
  await page.getByRole('button', { name: 'Lưu chính sách' }).click()
  await expect(page.getByText('Đã lưu chính sách', { exact: true })).toBeVisible()
  expect(saves).toEqual([{ ...policy, platformCommissionRatePercent: 0, sessionOpenBeforeMinutes: 180 }])
})

test('round-trips the certificate issuing authority without dropping AI keywords', async ({ page }) => {
  let certificate = {
    id: 1, code: 'TAX_CERT', name: 'Chứng chỉ thuế', defaultIssuingAuthority: 'Cơ quan A',
    aiKeywords: 'từ khóa đang dùng', displayOrder: 1, isActive: true,
  }
  await page.route('**/api/v1/admin/expert-certificate-configs**', (route) => {
    if (route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON()
      expect(payload).toMatchObject({ defaultIssuingAuthority: 'Cơ quan B', aiKeywords: 'từ khóa đang dùng' })
      expect(payload).not.toHaveProperty('issuingBody')
      expect(payload).not.toHaveProperty('sampleVerificationUrl')
      certificate = { ...certificate, ...payload }
      return route.fulfill({ json: ok(certificate) })
    }
    return route.fulfill({ json: ok([certificate]) })
  })
  await page.goto('/admin/quan-ly-chuyen-gia')
  await page.getByRole('tab', { name: 'Loại chứng chỉ' }).click()
  await page.getByRole('row', { name: /Chứng chỉ thuế/ }).getByRole('button', { name: 'Sửa', exact: true }).click()
  const authority = page.getByLabel('Cơ quan cấp')
  await expect(authority).toHaveValue('Cơ quan A')
  await authority.fill('Cơ quan B')
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(page.getByRole('row', { name: /Chứng chỉ thuế/ })).toContainText('Cơ quan B')
})

test('preserves an explicit eligibility setting and saves a correction through the API', async ({ page }) => {
  let document = {
    code: 'TEST_INVOICE', name: 'Hóa đơn kiểm thử',
    description: 'Không thuộc diện giảm trừ thuế TNCN.', isTaxEligible: true,
  }
  await page.route('**/api/v1/tax-document-types**', (route) => {
    if (route.request().method() === 'PUT') {
      const payload = route.request().postDataJSON()
      expect(payload).toMatchObject({ isTaxEligible: false, description: document.description })
      document = { ...document, ...payload }
      return route.fulfill({ json: ok(document) })
    }
    return route.fulfill({ json: ok([document]) })
  })
  await page.goto('/admin/cai-dat?tab=document-types')
  const row = page.getByRole('row', { name: /Hóa đơn kiểm thử/ })
  await expect(row).toContainText('Cho phép tính giảm trừ')
  await row.getByRole('button', { name: /Chỉnh sửa/ }).click()
  const form = page.getByRole('dialog')
  await form.getByRole('checkbox', { name: /Cho phép tính giảm trừ/ }).uncheck()
  await form.getByRole('button', { name: /Lưu thay đổi/ }).click()
  await expect(row).toContainText('Không tính giảm trừ')
  await page.reload()
  await expect(row).toContainText('Không tính giảm trừ')
})

test('toggles and deletes a custom dependent rule through the dependent-rules API', async ({ page }) => {
  let rules = [{
    ruleId: 'fixture', docType: 'CUSTOM_DOC', targetGroup: 'CUSTOM_GROUP',
    isActive: true, isMandatory: false, description: 'Mô tả nội bộ', alternativeGroup: 'CUSTOM_SET',
  }]
  await page.route('**/api/v1/dependent-rules**', (route) => {
    const method = route.request().method()
    if (method === 'PUT') {
      const payload = route.request().postDataJSON()
      expect(payload).toEqual({ isActive: false, isMandatory: false, description: 'Mô tả nội bộ' })
      rules[0] = { ...rules[0], ...payload }
      return route.fulfill({ json: ok(rules[0]) })
    }
    if (method === 'DELETE') rules = []
    return route.fulfill({ json: ok({ items: rules }) })
  })
  await page.goto('/admin/van-ban-quy-pham')
  const row = page.getByRole('row', { name: /CUSTOM_DOC/ })
  const toggle = row.getByRole('button', { name: 'Áp dụng quy tắc CUSTOM_DOC' })
  await expect(row).toContainText('CUSTOM_SET')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await row.getByRole('button', { name: 'Xóa quy tắc CUSTOM_DOC' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa quy tắc' }).click()
  await expect(row).toHaveCount(0)
})
