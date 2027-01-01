'use strict';
// Native Chromium checks run only in the existing unprivileged PR build job.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const PHONE_WIDTH = 640;
const HELP = "#helpBtn", LANGUAGE = "#langBtn", CLOSE = "#helpClose";
const artifacts = path.resolve('test-results/mobile-layout');

async function exerciseActions(page, language, label) {
  await page.locator('#fileInput').setInputFiles({name:'mobile-layout-with-a-long-name-for-narrow-screens.json', mimeType:'application/json', buffer:Buffer.from('[{"name":"Synthetic fixture","count":1}]')});
  await page.locator('#workspace').waitFor();
  const ja = language === 'ja';
  assert.ok(await page.getByRole('button', {name:ja ? '閉じる' : 'Close', exact:true}).isVisible(), label + ': close file');
  assert.ok(await page.getByRole('button', {name:ja ? '別ファイル' : 'Another file', exact:true}).isVisible(), label + ': replace file');
  assert.ok(await page.locator('.filebar').evaluate(bar => {
    const box = bar.getBoundingClientRect();
    return bar.scrollWidth <= bar.clientWidth && [...bar.querySelectorAll('button')].every(button => {
      const rect = button.getBoundingClientRect();
      return rect.width > 0 && rect.left >= box.left && rect.right <= box.right;
    });
  }), label + ': file controls fit');
  assert.equal(await page.locator('#encodingSelect').getAttribute('aria-label'), ja ? '文字コード' : 'Encoding');
  await page.locator('[data-view="table"]').click();
  assert.equal(await page.locator('.tab[aria-pressed="true"]').getAttribute('data-view'), 'table');
  assert.equal(await page.locator('#prevPage').getAttribute('aria-label'), ja ? '前のページ' : 'Previous page');
  assert.equal(await page.locator('#nextPage').getAttribute('aria-label'), ja ? '次のページ' : 'Next page');
  assert.equal(await page.locator('.table-footer').isVisible(), true, label + ': data pagination is not the informational footer');
}

async function main() {
  fs.mkdirSync(artifacts, {recursive:true});
  const browser = await chromium.launch();
  try {
    const cases = [];
    for (const language of ['ja', 'en']) {
      for (const [width, height] of [[1360,900], [PHONE_WIDTH + 1,568], [PHONE_WIDTH,568], [320,568], [390,844], [393,252]]) cases.push({file:'dist/index.html', language, width, height});
    }
    // Also load the compressed and root download variants, without duplicating the full matrix.
    cases.push({file:'dist/index.self-extract.html', language:'en', width:360, height:640});
    cases.push({file:'json-yaml-csv-viewer.html', language:'ja', width:1360, height:900});
    for (const {file, language, width, height} of cases) {
      const context = await browser.newContext({viewport:{width,height}, locale:language, reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [], requests = [];
      const label = `${file} ${language} ${width}x${height}`;
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
      try {
        await page.goto(pathToFileURL(path.resolve(file)).href);
        await page.locator(HELP).waitFor();
        if (await page.locator('html').getAttribute('lang') !== language) await page.locator(LANGUAGE).click();
        assert.equal((await page.locator('[data-i18n="localOnly"]').textContent()).trim(), language === 'en' ? 'Fully local processing' : '完全ローカル処理', label + ': privacy wording');
        assert.equal(await page.locator('body > footer').isVisible(), page.viewportSize().width > 820, label + ': informational footer breakpoint');
        await exerciseActions(page, language, label);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ': page width');
        // Responsive changes must not leave the informational footer in a stale state.
        await page.setViewportSize({width:PHONE_WIDTH + 1, height});
        assert.equal(await page.locator('body > footer').isVisible(), page.viewportSize().width > 820, label + ': wider resize');
        await page.setViewportSize({width:PHONE_WIDTH, height});
        assert.equal(await page.locator('body > footer').isVisible(), false, label + ': phone resize');
        await page.setViewportSize({width,height});
        if (file === 'dist/index.html' && [1360,320].includes(width)) await page.screenshot({path:path.join(artifacts, `${language}-${width}.png`), fullPage:true});

        await page.locator(HELP).click();
        const body = page.locator('#helpDialog .dialog-body');
        await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
        const finalItem = page.locator('#helpDialog .dialog-body p:visible, #helpDialog .dialog-body li:visible').last();
        const finalBox = await finalItem.boundingBox(), bodyBox = await body.boundingBox();
        assert.ok(finalBox && bodyBox && finalBox.y >= bodyBox.y - 1 && finalBox.y + finalBox.height <= bodyBox.y + bodyBox.height + 1, label + ': final Help guidance reachable');
        assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), label + ': Help width');
        const header = await page.locator('#helpDialog .dialog-head, #helpDialog .dialog-header').boundingBox();
        assert.ok(header && header.y >= 0 && header.y + header.height <= height, label + ': Help header visible');
        const beforeScroll = await page.evaluate(() => scrollY);
        await page.mouse.move(2, Math.floor(height / 2));
        await page.mouse.wheel(0,400);
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate(() => scrollY), beforeScroll, label + ': modal background locked');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Escape closes Help');
        await page.locator(HELP).click();
        await page.locator('#helpDialog').locator(CLOSE).first().click();
        assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Help reopens and closes');
        await page.locator('#resetBtn').click();
        assert.equal(await page.locator('#workspace').isVisible(), false, label + ': workspace closed');
        assert.ok(await page.locator('#emptyState').isVisible(), label + ': back to file selection');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'chooseBtn', label + ': focus returns to picker');
        assert.deepEqual(errors, [], label + ': console errors');
        assert.deepEqual(requests, [], label + ': no external runtime requests');
        console.log('PASS ' + label);
      } catch (error) {
        await page.screenshot({path:path.join(artifacts,'failure.png'), fullPage:true}).catch(() => {});
        throw new Error(label + ': ' + error.message, {cause:error});
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
