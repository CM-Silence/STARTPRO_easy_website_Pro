// 使用本地发布站和现有 Pailink 内容的可选回归测试。需要 Chrome 和可解析的 playwright-core。
// 指定 PAILINK_TEST_ORIGIN 后运行 node --test tests/responsive.browser.cjs。
// 只读测试服务需同时禁用访问统计。长词只追加到本次浏览器会话的 DOM。
const { test } = require('node:test')
const assert = require('node:assert/strict')

const origin = process.env.PAILINK_TEST_ORIGIN
const viewports = [[320, 568, 16], [568, 320, 16], [390, 844, 32], [768, 1024, 24], [1440, 900, 16]]
const languageMenu = 'header button[aria-expanded][title]'

test('官网多语言排版和切换', { skip: !origin && '未指定本地测试站点' }, async t => {
  const site = new URL(origin)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(site.hostname))
  const { chromium } = require('playwright-core')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  t.after(() => browser.close())
  const context = await browser.newContext({ baseURL: site.origin, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const frenchMenu = request => {
    const url = new URL(request.url())
    return url.origin === site.origin && url.pathname === '/api/navigation' && url.searchParams.get('lang') === 'fr'
  }
  let pendingMenu
  await context.route('**/*', async route => {
    const req = route.request()
    const local = new URL(req.url()).origin === site.origin
    if (pendingMenu && frenchMenu(req)) await pendingMenu
    return local && ['GET', 'HEAD'].includes(req.method()) ? route.continue() : route.abort()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const open = async (url, lang) => {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
    assert.equal(response.status(), 200)
    assert.equal((await response.text()).match(/<html[^>]* lang="([^"]+)"/)?.[1], lang)
    await page.locator(languageMenu).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
  }
  const resize = async (width, height, font) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(async px => {
      document.documentElement.style.fontSize = px + 'px'
      await document.fonts.ready
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    }, font)
  }
  await t.test('切换语言时不把旧菜单链接到新语言的路径', async () => {
    await open('/en/pages/home', 'en')
    const links = page.locator('header nav a')
    await links.first().waitFor({ state: 'attached' })
    let release
    pendingMenu = new Promise(resolve => { release = resolve })
    try {
      await page.locator(languageMenu).press('Enter')
      await Promise.all([
        page.waitForRequest(frenchMenu),
        page.locator('header [data-nav-panel] button:has(span[lang="fr"])').press('Enter')
      ])
      await page.locator('html[lang="fr"]').waitFor()
      const staleLinks = await links.count()
      const loaded = page.waitForResponse(res => frenchMenu(res.request()))
      release()
      await loaded
      assert.equal(staleLinks, 0)
    } finally {
      release()
      pendingMenu = undefined
    }
  })
  await t.test('不同语种、横竖屏和大字号下正文与标题不越界', async () => {
    for (const [url, lang] of [
      ['/pages/home', 'zh-CN'], ['/fr/pages/home', 'fr'], ['/de/pages/home', 'de'], ['/ja/pages/home', 'ja'],
      ['/en/pages/concept', 'en'], ['/en/pages/solutions', 'en'], ['/en/pages/mgs-104', 'en']
    ]) {
      await open(url, lang)
      if (lang === 'en') {
        await page.locator('main .feature-card h3, main .link-block__title').evaluateAll(nodes => {
          for (const node of nodes) node.append(' Netzinfrastrukturüberwachungsschnittstellenkonfiguration')
        })
      }
      for (const size of viewports) {
        await resize(...size)
        const failures = await page.evaluate(() => {
          const root = document.documentElement
          const problems = []
          if (root.scrollWidth > root.clientWidth) problems.push('页面出现横向滚动')
          for (const e of document.querySelectorAll('main h1, main h2, main h3, main p, main label, main .banner-slide-button')) {
            if (!e.clientWidth || e.closest('[aria-hidden=true], pre, .table-block__wrapper')) continue
            const box = e.getBoundingClientRect()
            if (box.left < -2 || box.right > root.clientWidth + 2 || e.scrollWidth > e.clientWidth + 2) {
              problems.push(e.textContent.slice(0, 48))
            }
          }
          return problems
        })
        assert.deepEqual(failures, [], url + ' ' + size.join(' × ') + ' ' + failures.join(', '))
      }
    }
  })
  assert.deepEqual(errors, [])
})
