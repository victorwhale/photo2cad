// Optional browser regression checks. Start the static server as described in README.
const { chromium, webkit } = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
const photo = path.join(__dirname, '../docs/amsterdam.jpg')
async function run() {
  const url = process.env.STUDIO_URL || 'http://127.0.0.1:8080/'
  const engine = process.argv.includes('--webkit') ? webkit : chromium
  const b = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  )
  try {
    for (const mobile of [false, true]) {
      const tag = mobile ? 'mobile' : 'wide'
      const p = await b.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 940 },
        locale: mobile ? 'fr-FR' : 'en-US',
        hasTouch: mobile,
        isMobile: mobile,
        acceptDownloads: true,
      })
      p.setDefaultTimeout(15000)
      const errors = []
      p.on('pageerror', (e) => {
        errors.push(e.message)
        console.error('pageerror', e.message)
      })
      p.on('response', (r) => {
        if (r.status() >= 400 && !r.url().includes('favicon')) errors.push(r.url())
      })
      await p.goto(url)
      await p.waitForFunction(() => document.querySelector('#vectors'))
      console.log(tag, await p.locator('#count').textContent(), await p.locator('#scale').textContent())
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      assert.ok(
        await p
          .locator('#vectors')
          .getAttribute('d')
          .then((x) => x.length > 180),
      )
      async function pos(x, y) {
        await p.locator('#shot').scrollIntoViewIfNeeded()
        return p.evaluate(
          ([x, y]) => {
            const t = new DOMPoint(x, y).matrixTransform(document.querySelector('#shot').getScreenCTM())
            return [t.x, t.y]
          },
          [x, y],
        )
      }
      const click = async (x, y) => {
        const a = await pos(x, y)
        if (mobile) await p.touchscreen.tap(...a)
        else await p.mouse.click(...a)
      }
      const figures = () => p.locator('#plan polygon').count()
      const download = async (kind, unit) => {
        const event = p.waitForEvent('download')
        await p.click('#' + kind)
        const file = await event
        assert.equal(file.suggestedFilename(), 'facade-' + unit + '.' + kind)
        const chunks = []
        for await (const chunk of await file.createReadStream()) chunks.push(chunk)
        const contents = Buffer.concat(chunks).toString('utf8')
        if (kind === 'dxf') {
          assert.ok(contents.includes('$INSUNITS\r\n70\r\n' + (unit === 'mm' ? 4 : 0)))
          assert.ok(contents.includes('CONTOURS'))
        } else {
          assert.ok(contents.includes('width="' + (unit === 'mm' ? '4200mm' : '1280px') + '"'))
          assert.ok(contents.includes('<polyline'))
        }
      }
      assert.equal(await p.isDisabled('#pascal'), true)
      if (!mobile) for (const kind of ['svg', 'dxf']) await download(kind, 'px')
      await p.click('#sample')
      await p.waitForFunction(() => document.querySelectorAll('#plan polygon').length === 4)
      const saved = p.waitForEvent('download')
      await p.click('#pascal')
      const scene = JSON.parse(require('node:fs').readFileSync(await (await saved).path(), 'utf8'))
      assert.deepEqual(scene.nodes.wall_facade.children, ['window_1', 'door_2', 'window_3'])
      assert.deepEqual(scene.nodes.wall_facade.end, [7.2, 0])
      await click(12, 40)
      assert.equal(await figures(), 4)
      assert.equal(await p.isDisabled('#dxf'), false)
      await click(150, 185)
      await click(150, 185)
      assert.equal(await figures(), 4)
      await click(247, 300)
      assert.equal(await figures(), 5)
      await p.click('#undo')
      assert.equal(await figures(), 4)
      await p.click('#redo')
      assert.equal(await figures(), 5)
      await p.locator('#sizes button').last().click()
      assert.equal(await figures(), 4)
      if (!mobile) {
        const old = await p.locator('#scale').textContent()
        const [a, c] = await pos(88, 106)
        await p.mouse.move(a, c)
        await p.mouse.down()
        await p.mouse.move(a + 9, c + 7, { steps: 4 })
        await p.mouse.up()
        assert.equal(await p.locator('#scale').textContent(), old)
        await p.click('#undo')
        assert.equal(await figures(), 4)
      }
      await p.setInputFiles('#file', photo)
      await p.waitForFunction(() => document.getElementById('image').getAttribute('href').startsWith('blob:'))
      assert.equal(await p.isDisabled('#dxf'), false)

      await p.selectOption('#unit', '1000')
      await p.fill('#width', '4,2')
      await p.fill('#height', '3.5')
      for (const pt of [
        [247, 60],
        [250, 930],
        [1040, 868],
        [1030, 254],
      ]) {
        await click(...pt)
      }
      assert.equal(await figures(), 1)
      assert.ok((await p.locator('#scale').textContent()).endsWith('mm'))
      await click(5, 40)
      assert.equal(await figures(), 1)
      await click(868, 290)
      await click(988, 835)
      assert.equal(await figures(), 2)

      const before = await p.locator('#sizes').textContent()
      await p.click('#plus')
      await p.selectOption('#unit', '1')
      assert.equal(await p.inputValue('#width'), '4200')
      assert.equal(await p.locator('#sizes').textContent(), before)
      await p.click('#fit')
      await p.selectOption('#detail', '2')
      console.log('detail', await p.locator('#count').textContent())
      if (!mobile) for (const kind of ['svg', 'dxf']) await download(kind, 'mm')
      await p.uncheck('#auto')
      assert.equal(await p.locator('#vectors').getAttribute('d'), '')

      await p.click('#reset')
      for (const pt of [
        [190, 100],
        [900, 100],
        [900, 830],
        [190, 830],
      ])
        await click(...pt)
      assert.equal(await figures(), 1)
      assert.equal(await p.inputValue('#width'), '')
      assert.ok((await p.locator('#scale').textContent()).endsWith('px'))
      await p.click('#undo')
      assert.equal(await figures(), 2)
      assert.equal(await p.inputValue('#width'), '4200')
      await p.click('#redo')
      assert.equal(await figures(), 1)
      await p.click('#undo')
      assert.equal(await figures(), 2)
      await p.click('#reset')
      for (const pt of [
        [180, 100],
        [900, 100],
        [900, 830],
        [720, 290],
      ])
        await click(...pt)
      assert.equal(await figures(), 2)
      await p.click('#cancel')
      assert.equal(await figures(), 2)
      await p.setInputFiles('#file', { name: 'bad.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') })
      await p.waitForSelector('#instruction.error')
      assert.equal(await figures(), 2)
      await p.click('#lang')
      assert.equal(await p.locator('html').getAttribute('lang'), mobile ? 'en' : 'fr')
      assert.deepEqual(errors, [])
      console.log('PASS', tag)
      await p.close()
    }
  } finally {
    await b.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
