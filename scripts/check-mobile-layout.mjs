import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = 'http://127.0.0.1:4173';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {stdio:'inherit'});
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { ready = (await fetch(url)).ok; } catch {}
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, 'Vite preview did not start');
  browser = await chromium.launch({headless:true});
  await mkdir('layout-checks', {recursive:true});
  for (const [width,height] of [[320,568],[360,640],[393,735],[412,800],[430,932]]) {
    const context = await browser.newContext({viewport:{width,height}, isMobile:true, hasTouch:true, deviceScaleFactor:1, serviceWorkers:'block'});
    const page = await context.newPage();
    // This is a local layout check: external font services and APIs are unnecessary.
    await page.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await page.locator('.nova-assistant-home').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const rect = e => { const r=e.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}; };
      const tiles = [...document.querySelectorAll('.nova-assistant-grid .nova-assistant-tile')];
      return {viewport:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,tiles:tiles.map(rect),nav:rect(document.querySelector('.app-shell > nav')),portrait:rect(document.querySelector('.nova-home-portrait')),columns:getComputedStyle(document.querySelector('.nova-assistant-grid')).gridTemplateColumns.split(' ').length};
    });
    console.log(width+'x'+height, JSON.stringify(layout));
    await page.screenshot({path:'layout-checks/home-'+width+'x'+height+'.png',fullPage:true});
    assert.equal(layout.tiles.length,6,'Expected all six home tiles');
    assert.equal(layout.columns,2,'Expected two columns');
    assert.ok(layout.documentWidth <= width+1,'Horizontal overflow');
    assert.ok(layout.tiles.every(t=>t.left>=-1&&t.right<=width+1&&t.height>=44),'Tiles must fit width and remain touchable');
    assert.ok(layout.tiles.every(t=>t.bottom<=layout.nav.top+1),'Navigation must not overlap tiles');
    assert.ok(layout.portrait.height>=135,'Portrait must remain visible');
    if(height>=640) assert.ok(layout.nav.bottom<=height+2,'Normal phone: all tiles and navigation must fit without scrolling');
    for (const tile of await page.locator('.nova-assistant-tile').all()) {
      await tile.click({trial:true,timeout:3000});
    }
    await context.close();
  }
} finally {
  if(browser) await browser.close();
  server.kill();
}
