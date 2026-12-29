// 与 responsive.browser.cjs 使用同一个只读 Pailink 测试站。所有外部请求和写入均拦截。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

const origin = process.env.PAILINK_TEST_ORIGIN
const pdf = process.env.PAILINK_TEST_PDF || '/docs/test/test1'
const language = 'header button[title][aria-expanded]'

test('旧浏览器及脚本加载失败时的官网浏览', { skip: !origin && '未指定本地测试站点' }, async t => {
  const site = new URL(origin)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(site.hostname))
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  t.after(() => browser.close())

  async function openPage(t, options = {}) {
    const context = await browser.newContext({
      baseURL: site.origin, serviceWorkers: 'block', viewport: { width: 360, height: 640 }, ...options
    })
    const errors = []
    t.after(async () => {
      await context.close()
      assert.deepEqual(errors, [])
    })
    await context.route('**/*', route => {
      const req = route.request()
      const local = new URL(req.url()).origin === site.origin
      return local && ['GET', 'HEAD'].includes(req.method()) ? route.continue() : route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror', e => errors.push(e.message))
    return page
  }

  await t.test('手机浏览器切换系统和自动深色后，主题、产品图和页脚图标保持原色', async t => {
    const page = await openPage(t, { isMobile: true, hasTouch: true, reducedMotion: 'reduce', colorScheme: 'light' })
    const cdp = await page.context().newCDPSession(page)
    await page.goto('/pages/home')
    await page.locator(language).waitFor()
    const product = page.locator('[class*="ProductShowcaseCard_visual"] img').first()
    const social = page.locator('footer [class*="socialRow"]')
    const capture = async target => {
      await target.scrollIntoViewIfNeeded()
      await target.evaluate(async el => {
        const images = el.matches('img') ? [el] : Array.from(el.querySelectorAll('img'))
        await Promise.all(images.map(img => img.decode()))
        await document.fonts.ready
      })
      return target.screenshot({ animations: 'disabled' })
    }
    const baseline = [await capture(product), await capture(social)]
    const theme = await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme)
    assert.ok(theme.includes('only'))
    await page.emulateMedia({ colorScheme: 'dark' })
    for (const enabled of [false, true]) {
      await cdp.send('Emulation.setAutoDarkModeOverride', { enabled })
      assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), theme)
      assert.ok(baseline[0].equals(await capture(product)), '产品图被浏览器自动改色')
      assert.ok(baseline[1].equals(await capture(social)), '页脚图标被浏览器自动改色')
      const issues = await page.evaluate(() => {
        const blended = Array.from(document.images).filter(img => getComputedStyle(img).mixBlendMode !== 'normal')
        const repainted = document.querySelectorAll('footer a[aria-label][style*="background-color"]')
        return [blended.length, repainted.length]
      })
      assert.deepEqual(issues, [0, 0])
    }
  })

  await t.test('仅确认绑定时提交确认码，过期或身份冲突时可返回登录', async t => {
    const page = await openPage(t, { isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } })
    const code = 't'.repeat(43)
    const attempts = []
    // 所有认证请求都由本测试处理，绝不发送到站点。
    await page.route('**/api/auth/**', route => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === '/api/auth/keycloak/pending-link') return route.fulfill({ json: {
        success: true, data: { code, methodName: 'Keycloak', preferredUsername: 'fixture', email: 'x'.repeat(48) + '@example.org' }
      } })
      if (path === '/api/auth/keycloak/methods') return route.fulfill({ json: {
        success: true, data: [{ key: 'local', type: 'local', displayName: '本地登录' }]
      } })
      if (path === '/api/auth/login') {
        attempts.push(request.postDataJSON().linkCode)
        return route.fulfill({ status: 409, json: { success: false, message: '测试绑定失效' } })
      }
      return route.fulfill({ status: 401, json: { success: false } })
    })
    await page.goto('/admin/login?sso=link')
    await page.getByText('绑定已有后台账号').waitFor()
    assert.equal(await page.locator('bdi').last().evaluate(el => el.getBoundingClientRect().right <= innerWidth), true)
    const submit = async name => {
      await page.locator('#username').fill('fixture')
      await page.locator('#password').fill('test-local-only')
      await page.getByRole('button', { name, exact: true }).click()
    }
    await submit('确认绑定并登录')
    await page.getByText(/绑定已过期/).waitFor()
    await page.getByText('返回选择登录方式').click()
    await submit('登录')
    await page.getByText('测试绑定失效').first().waitFor()
    assert.deepEqual(attempts, [code, undefined])
    await page.goto('/admin/sso?error=identity_conflict')
    await page.getByRole('alert').filter({ hasText: '身份映射' }).waitFor()
    await page.getByRole('link', { name: '返回登录' }).waitFor()
  })

  await t.test('缺少观察器和转场接口、拒绝本地存储、仅有旧式媒体查询事件', async t => {
    const page = await openPage(t)
    await page.addInitScript(() => {
      delete window.ResizeObserver
      delete window.IntersectionObserver
      delete Element.prototype.getAnimations
      delete Element.prototype.toggleAttribute
      delete Promise.withResolvers
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } })
      Object.defineProperty(navigator, 'serviceWorker', { get() { throw new DOMException('blocked', 'SecurityError') } })
      Object.defineProperties(MediaQueryList.prototype, {
        addEventListener: { value: undefined }, removeEventListener: { value: undefined }
      })
    })
    await page.goto('/pages/home')
    await page.locator(language).waitFor()
    assert.equal(await page.locator('html.lenis').count(), 0)
    await page.locator('.news-card').first().waitFor()
    const controls = page.locator('.banner-arrow-right, .banner-indicators button')
    const transparent = await controls.evaluateAll(nodes =>
      nodes.filter(el => getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)').length)
    assert.equal(transparent, 0)
    await page.locator('.banner-arrow-right').first().click()
    await page.locator('.banner-slide-container > div > div:nth-child(2)[aria-hidden="false"]').waitFor()
    await page.locator(language).click()
    await page.locator('[data-nav-panel] [lang="en"]').first().waitFor()
    await page.keyboard.press('Escape')
    const menu = page.locator('header button[aria-expanded]:visible:not([title])').first()
    await menu.click()
    await page.locator('nav[data-nav-panel]').waitFor()
    await page.setViewportSize({ width: 1300, height: 820 })
    await page.locator('nav[data-nav-panel]').waitFor({ state: 'detached' })
    assert.notEqual(await page.locator('html').evaluate(root => getComputedStyle(root).overflowY), 'hidden')
    await page.locator('header nav button').first().click()
    await page.locator('[data-nav-panel] a[href="/pages/mgs-104"]').click()
    await page.waitForURL('**/pages/mgs-104')
    await page.locator('main article').waitFor()
    await page.goto('/pages/joinus')
    await page.waitForFunction(() => document.querySelector('main iframe')?.offsetHeight > 160)
    const job = page.locator('summary.pa-job-header').first()
    await job.focus()
    await page.keyboard.press('Space')
    await page.locator('.pa-job-card[open] .pa-job-body').first().waitFor()
    await page.goto('/pages/contact')
    await page.locator('.contact-form-container form').waitFor()
    await page.goto(pdf)
    await page.locator('.doc-html a[download]').waitFor()
    assert.equal(await page.locator('canvas.pdf-viewer__canvas').count(), 0)
    await page.setViewportSize({ width: 320, height: 600 })
    await page.locator('.doc-logo .doc-menu-btn').click()
    await page.locator('.doc-aside.is-open a').first().waitFor()
    await page.setViewportSize({ width: 1200, height: 820 })
    await page.locator('.doc-aside.is-open').waitFor({ state: 'detached' })
  })

  await t.test('转场接口存在但调用失败时，链接仍可跳转且无遮罩挡住新页', async t => {
    const page = await openPage(t)
    await page.addInitScript(() => {
      Element.prototype.getAnimations = () => { throw new Error('not implemented') }
    })
    await page.goto('/pages/home')
    await page.locator(language).waitFor()
    // 官网在首屏稳定 800ms 后才启用转场。
    await page.waitForTimeout(950)
    await page.locator('header button[aria-expanded]:visible:not([title])').first().click()
    await page.locator('nav[data-nav-panel] button').first().click()
    await page.locator('nav[data-nav-panel] a[href="/pages/mgs-104"]').click()
    await page.waitForURL('**/pages/mgs-104')
    await page.locator(language).click()
    await page.locator('[data-nav-panel] [lang="en"]').first().waitFor()
  })

  await t.test('完全禁用脚本仍可打开子栏目、切换语言、看新闻和访问 PDF', async t => {
    const page = await openPage(t, { javaScriptEnabled: false })
    await page.goto('/pages/home')
    await page.locator('main .news-card').first().waitFor()
    await page.locator('.logo-wall-link img').first().waitFor()
    await page.locator('header details').filter({ has: page.locator('nav') }).locator('summary').click()
    await page.locator('header nav a[href="/pages/mgs-104"]').click()
    await page.waitForURL('**/pages/mgs-104')
    await page.locator('main article').waitFor()
    await page.locator('header details').filter({ has: page.locator('a[lang="en"]') }).locator('summary').click()
    await page.locator('header details a[lang="en"]').click()
    await page.waitForURL('**/en/pages/mgs-104')
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    await page.goto('/pages/joinus')
    await page.locator('summary.pa-job-header').first().click()
    await page.locator('.pa-job-card[open] .pa-job-body').first().waitFor()
    await page.goto('/pages/contact')
    await page.locator('.contact-form-container a[href^="mailto:"], .contact-form-container a[href^="tel:"]').first().waitFor()
    assert.equal(await page.locator('.contact-form-container form').count(), 0)
    await page.goto(pdf)
    await page.locator('.doc-native-nav summary').click()
    await page.locator('.doc-native-nav a').first().waitFor()
    await page.locator('.doc-html a[download]').waitFor()
  })

  await t.test('浏览器启用脚本但脚本包无法下载，首屏仍有可用的链接和正文', async t => {
    const page = await openPage(t)
    await page.route('**/_next/static/chunks/**', route => route.abort())
    await page.goto('/pages/home')
    await page.locator('main .news-card').first().waitFor()
    await page.locator('.logo-wall-link[href]').first().waitFor()
    assert.equal(await page.locator('.banner-arrow-right').count(), 0)
    await page.locator('header details').filter({ has: page.locator('nav') }).locator('summary').click()
    await page.locator('header nav a[href="/pages/mgs-104"]').click()
    await page.waitForURL('**/pages/mgs-104')
    await page.locator('main article').waitFor()
    await page.goto(pdf)
    const href = await page.locator('.doc-html a[download]').getAttribute('href')
    assert.ok(href)
    const url = new URL(href, site)
    assert.equal(url.origin, site.origin)
    const file = await page.request.get(url.href, { maxRedirects: 0 })
    assert.equal(file.status(), 200)
    assert.equal((await file.body()).subarray(0, 5).toString(), '%PDF-')
  })

  await t.test('浏览器无法渲染画布时保留 PDF 原件', async t => {
    const page = await openPage(t)
    await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
    await page.goto(pdf)
    await page.locator('.pdf-viewer--error p[role="status"]').waitFor()
    await page.locator('.doc-html a[download]').waitFor()
  })

  await t.test('现代浏览器保持 PDF 预览、缩放与翻页', async t => {
    const page = await openPage(t)
    await page.goto(pdf)
    const canvas = page.locator('.pdf-viewer__canvas')
    await canvas.waitFor()
    await page.locator('.pdf-viewer__loading').waitFor({ state: 'detached' })
    const before = await canvas.evaluate(el => el.width)
    await page.locator('.pdf-viewer__zoom button').last().click()
    await page.waitForFunction(w => document.querySelector('.pdf-viewer__canvas').width > w, before)
    const next = page.locator('.pdf-viewer__nav button').last()
    if (await next.isEnabled()) {
      await next.click()
      assert.equal(await page.locator('.pdf-viewer__page-input').inputValue(), '2')
    }
  })
})
