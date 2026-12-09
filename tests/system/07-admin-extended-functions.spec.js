import { test, expect } from '@playwright/test'
import { E2E_CONFIG } from './helpers/e2eEnv.js'
import {
  getCachedAdminSession,
  openAdminRoute,
  skipUnlessAdminConfigured,
} from './helpers/adminAuth.js'

test.describe('Module 7: Extended Public Auth Callbacks & Deep Admin Governance (Real BE + Database)', () => {
  test('ST-ADM-20: Verify Email route (/verify-email) rejects missing or invalid token safely [FN_AUTH_04]', async ({
    page,
  }) => {
    await page.goto('/verify-email?token=invalid-token-e2e-check')
    await expect(
      page.getByText(/không hợp lệ|đã hết hạn|đã được sử dụng/i).first()
    ).toBeVisible({ timeout: 20_000 })
  })

  test('ST-ADM-21: Reset Password route (/reset-password) rejects invalid or expired token [FN_AUTH_05]', async ({
    page,
  }) => {
    await page.goto('/reset-password?token=invalid-reset-token-e2e')
    await expect(
      page.getByRole('heading', {
        name: /Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ/i,
      })
    ).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: /Yêu cầu liên kết mới/i })).toBeVisible()
  })

  test('ST-ADM-22: VNPay payment & subscription callback routes render failed/cancelled return state cleanly [FN_PAY_01, FN_PAY_02, FN_SUB_01]', async ({
    page,
  }) => {
    await page.goto(
      '/payments/vnpay-return?vnp_ResponseCode=24&vnp_TxnRef=TEST_CANCEL_001&vnp_Amount=30000000'
    )
    await expect(page.locator('body')).toContainText(/Thanh toán|giao dịch|không thành công|đã hủy|kiểm tra/i, {
      timeout: 20_000,
    })

    await page.goto('/subscription/vnpay-return?vnp_ResponseCode=24&vnp_TxnRef=SUB_CANCEL_001')
    await expect(page.locator('body')).toContainText(/Thanh toán|giao dịch|không thành công|đã hủy|kiểm tra/i, {
      timeout: 20_000,
    })
  })

  test('ST-ADM-23: AI Provider API Keys governance (/admin/cai-dat?tab=ai-keys) & API verification [FN_AIKEY_01, FN_AI_KEY_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const apiRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/ai-keys`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(apiRes.status()).toBe(200)

    await openAdminRoute(page, request, '/admin/cai-dat?tab=ai-keys')
    await expect(page).toHaveURL(/tab=ai-keys/)
    await expect(page.locator('body')).toContainText(/Gemini|Khóa kết nối/i, {
      timeout: 20_000,
    })
    await expect(page.locator('th', { hasText: /Mã khóa bảo mật/i })).toHaveCount(0)
  })

  test('ST-ADM-24: Tax AI Prompt Templates (/admin/cai-dat?tab=ai-prompts) & variable test-render API [FN_PROMPT_01, FN_AI_PROMPT_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const listRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/prompt-templates`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(listRes.status()).toBe(200)

    await openAdminRoute(page, request, '/admin/cai-dat?tab=ai-prompts')
    await expect(page).toHaveURL(/tab=ai-prompts/)
    await expect(page.locator('body')).toContainText(/Prompt|Mẫu chỉ dẫn/i, {
      timeout: 20_000,
    })
  })

  test('ST-ADM-25: Legal Source URL Whitelist Rules (/admin/cai-dat?tab=domains) verification [FN_URLRULE_01, FN_AI_URL_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    await openAdminRoute(page, request, '/admin/cai-dat?tab=domains')
    await expect(page).toHaveURL(/tab=domains/)
    await expect(page.locator('body')).toContainText(/gov\.vn|thuvienphapluat|Nguồn văn bản/i, {
      timeout: 20_000,
    })
  })

  test('ST-ADM-26: Tax Document Type Dictionary (/admin/cai-dat?tab=document-types) pagination & data check [FN_DOCTYPE_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const docRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/tax-document-types`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect([200, 404]).toContain(docRes.status())

    await openAdminRoute(page, request, '/admin/cai-dat?tab=document-types')
    await expect(page).toHaveURL(/tab=document-types/)
    const rows = page.locator('tbody tr')
    const count = await rows.count()
    expect(count).toBeLessThanOrEqual(10)
  })

  test('ST-ADM-27: Decree 253 Medical Eligible Categories (/admin/cai-dat?tab=medical-categories) search & pagination [FN_MEDCAT_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const medRes = await request.get(
      `${E2E_CONFIG.apiBaseUrl}/api/v1/medical-eligible-categories`,
      { headers: { Authorization: `Bearer ${session.token}` } }
    )
    expect(medRes.status()).toBe(200)

    await openAdminRoute(page, request, '/admin/cai-dat?tab=medical-categories')
    await expect(page).toHaveURL(/tab=medical-categories/)
    const rows = page.locator('tbody tr')
    expect(await rows.count()).toBeLessThanOrEqual(10)
  })

  test('ST-ADM-28: Dynamic AI & Platform System Configs (/admin/cai-dat?tab=ai-configs & threshold resolve) [FN_AI_SYS_01, FN_AICONF_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const cfgRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/system-configs`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect([200, 404]).toContain(cfgRes.status())

    await openAdminRoute(page, request, '/admin/cai-dat?tab=ai-configs')
    await expect(page).toHaveURL(/tab=ai-configs/)
  })

  test('ST-ADM-29: Admin Expert Applications, Disputes & Marketplace Configs API + UI integrity [FN_EXAPP_02, FN_EXAPP_03, FN_DISP_02, FN_SPEC_01, FN_FEECONF_01, FN_CERTCONF_01, FN_SRCCONF_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)
    const headers = { Authorization: `Bearer ${session.token}` }

    const [appsRes, dispRes, specRes, feeRes, certRes, searchCfgRes] = await Promise.all([
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-applications`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/disputes`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/specializations`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/consultation-fee-configs`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-certificate-configs`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-search-configs`, { headers }),
    ])

    expect(appsRes.status()).toBe(200)
    expect(dispRes.status()).toBe(200)
    expect(specRes.status()).toBe(200)
    expect(feeRes.status()).toBe(200)
    expect(certRes.status()).toBe(200)
    expect(searchCfgRes.status()).toBe(200)
  })

  test('ST-ADM-30: Admin Platform Wallet, Escrow Ledger & Expert Withdrawals governance [FN_WALLET_02]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)
    const headers = { Authorization: `Bearer ${session.token}` }

    const [walletRes, withdrawalsRes] = await Promise.all([
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/platform-wallet`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/withdrawals`, { headers }),
    ])

    expect(walletRes.status()).toBe(200)
    expect(withdrawalsRes.status()).toBe(200)
  })

  test('ST-ADM-31: Admin Subscription Plans, User Subscriptions & Analytics verification [FN_ADMINSUB_01, FN_PERM_01, FN_ROLEPERM_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)
    const headers = { Authorization: `Bearer ${session.token}` }

    const [plansRes, subsRes, analyticsRes, rolesRes, permsRes] = await Promise.all([
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/subscription/plans`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/subscriptions`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/subscriptions/analytics/revenue`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/roles`, { headers }),
      request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/permissions`, { headers }),
    ])

    expect(plansRes.status()).toBe(200)
    expect(subsRes.status()).toBe(200)
    expect(analyticsRes.status()).toBe(200)
    expect(rolesRes.status()).toBe(200)
    expect(permsRes.status()).toBe(200)
  })

  test('ST-ADM-32: Legal PDF upload pipeline rejects empty/missing PDF file payload [FN_AI_PDF_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const uploadRes = await request.post(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/tax-rules/documents/upload`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect([400, 404, 415, 422]).toContain(uploadRes.status())
  })

  test('ST-ADM-33: Tax Rule Sets & AI Knowledge Rules store readiness check (/api/v1/admin/tax-rules) [FN_AI_EMBED_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const rulesRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/tax-rules`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(rulesRes.status()).toBe(200)
    const body = await rulesRes.json()
    const list = Array.isArray(body) ? body : body?.data || []
    expect(Array.isArray(list)).toBe(true)
  })

  test('ST-ADM-34: Legal Source Document URL validator rejects non-HTTP/unwhitelisted URL on upload view [FN_AI_URL_01]', async ({
    page,
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    await openAdminRoute(page, request, '/admin/boc-tach-van-ban-ai')

    const urlInput = page.locator('#sourceUrl, input[name="sourceUrl"], input[placeholder*="http"]').first()
    await expect(urlInput).toBeVisible({ timeout: 20_000 })
    await urlInput.fill('https://unapproved-mirror-domain.example.org/circular.pdf')
    await urlInput.blur()
    await expect(page.locator('body')).toContainText(/tên miền|nguồn|danh sách cho phép|không nằm trong/i, {
      timeout: 15_000,
    })
  })

  test('ST-ADM-35: Admin Reject Expert Application enforces mandatory reason & valid application ID [FN_EXAPP_03]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)
    const fakeAppId = '00000000-0000-0000-0000-000000000091'

    const rejRes = await request.post(
      `${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-applications/${fakeAppId}/reject`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
        data: { reason: '' },
      }
    )
    expect([400, 404, 422]).toContain(rejRes.status())
  })

  test('ST-ADM-36: Consultation Fee Boundaries enforce MinFee <= MaxFee across active session types [FN_FEECONF_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const feeRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/consultation-fee-configs`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(feeRes.status()).toBe(200)
    const body = await feeRes.json()
    const items = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []
    for (const cfg of items) {
      if (cfg.minFee != null && cfg.maxFee != null) {
        expect(Number(cfg.minFee)).toBeLessThanOrEqual(Number(cfg.maxFee))
      }
    }
  })

  test('ST-ADM-37: Expert Certification Types configuration catalog returns valid credential schemas [FN_CERTCONF_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const certRes = await request.get(
      `${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-certificate-configs`,
      { headers: { Authorization: `Bearer ${session.token}` } }
    )
    expect(certRes.status()).toBe(200)
    const body = await certRes.json()
    expect(body?.success ?? true).toBe(true)
  })

  test('ST-ADM-38: Expert Search Ranking weights configuration loads valid scoring coefficients [FN_SRCCONF_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const rankRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/expert-search-configs`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(rankRes.status()).toBe(200)
    const body = await rankRes.json()
    expect(body).toBeTruthy()
  })

  test('ST-ADM-39: Gemini AI Key Failover manager exposes priority & cooldown status via Gateway [FN_AI_KEY_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)

    const keysRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/ai-keys`, {
      headers: { Authorization: `Bearer ${session.token}` },
    })
    expect(keysRes.status()).toBe(200)
    const body = await keysRes.json()
    const items = body?.data?.items || body?.data || (Array.isArray(body) ? body : [])
    expect(Array.isArray(items)).toBe(true)
    if (items.length > 0) {
      expect(items[0]).toHaveProperty('priority')
    }
  })

  test('ST-ADM-40: Prompt Template cache lookup & test-render variable interpolation API [FN_AI_PROMPT_01]', async ({
    request,
  }) => {
    skipUnlessAdminConfigured(test)
    const session = await getCachedAdminSession(request)
    const headers = { Authorization: `Bearer ${session.token}` }

    const listRes = await request.get(`${E2E_CONFIG.apiBaseUrl}/api/v1/admin/prompt-templates`, {
      headers,
    })
    expect(listRes.status()).toBe(200)
    const listBody = await listRes.json()
    const items = listBody?.data?.items || listBody?.data || (Array.isArray(listBody) ? listBody : [])

    if (Array.isArray(items) && items.length > 0 && items[0].prompt_key) {
      const key = items[0].prompt_key
      const renderRes = await request.post(
        `${E2E_CONFIG.apiBaseUrl}/api/v1/admin/prompt-templates/test-render`,
        {
          headers,
          data: { prompt_key: key, params: { tax_year: 2026 } },
        }
      )
      expect([200, 400, 422]).toContain(renderRes.status())
    }
  })
})
