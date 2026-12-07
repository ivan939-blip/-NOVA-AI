import {pdfFixture} from './pdf-fixture.mjs';
import {docxFixture} from './docx-fixture.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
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
    assert.equal(layout.tiles.length,6,'Expected all six approved home tiles');
    assert.equal(await page.locator('[data-go="video"], #video-prompt, #generate-real-video').count(),0,'Removed video studio must not appear');
    assert.equal(layout.columns,2,'Expected two columns');
    assert.ok(layout.documentWidth <= width+1,'Horizontal overflow');
    assert.ok(layout.tiles.every(t=>t.left>=-1&&t.right<=width+1&&t.height>=44),'Tiles must fit width and remain touchable');
    assert.ok(layout.tiles.every(t=>t.bottom<=layout.nav.top+1),'Navigation must not overlap tiles');
    assert.ok(layout.portrait.height>=135,'Portrait must remain visible');
    if(height>=640) assert.ok(layout.nav.bottom<=height+2,'Normal phone: all tiles and navigation must fit without scrolling');
    for (const tile of await page.locator('.nova-assistant-tile').all()) {
      await tile.click({trial:true,timeout:3000});
    }

    if (width === 393) {
      const artwork = await page.evaluate(async () => {
        const portrait = document.querySelector('.nova-home-portrait img');
        const logo = document.querySelector('.nova-home-brand img');
        await Promise.all([portrait.decode(), logo.decode()]);
        const tiles = [...document.querySelectorAll('.nova-assistant-tile')];
        return {
          portrait: portrait.currentSrc,
          filter: getComputedStyle(portrait).filter,
          logo: logo.currentSrc,
          tileArt: tiles.map(tile => getComputedStyle(tile).getPropertyValue('--tile-art').trim()),
          shimmer: getComputedStyle(tiles[0], '::after').animationName,
          navFrame: getComputedStyle(document.querySelector('.app-shell > nav'), '::before').borderImageSource,
        };
      });
      assert.match(artwork.portrait, /heroine-[^/]+\.webp$/);
      assert.equal(artwork.filter, 'none');
      assert.match(artwork.logo, /winged-logo-[^/]+\.webp$/);
      assert.ok(artwork.tileArt.every(value => value.startsWith('url(')));
      assert.equal(new Set(artwork.tileArt).size, 6);
      assert.match(artwork.navFrame, /nav-frame-[^/]+\.webp/);
      assert.equal(artwork.shimmer, 'crimson-shimmer');
      await page.emulateMedia({reducedMotion: 'reduce'});
      assert.equal(await page.locator('.nova-assistant-tile').first().evaluate(tile =>
        getComputedStyle(tile, '::after').animationName), 'none');
      await page.emulateMedia({reducedMotion: 'no-preference'});
    }

    if (width === 393) {
      const returningContext = await browser.newContext({
        viewport: {width, height}, isMobile: true, hasTouch: true, serviceWorkers: 'block',
      });
      const returningPage = await returningContext.newPage();
      await returningPage.route('**/*', route =>
        new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      await returningPage.goto(url);
      const savedPortrait = await returningPage.evaluate(() => {
        const portrait = document.createElement('canvas').toDataURL('image/png');
        localStorage.setItem('nova-realistic-portrait', JSON.stringify(portrait));
        return portrait;
      });
      await returningPage.reload();
      const homePortrait = returningPage.locator('.nova-home-portrait img');
      assert.match(await homePortrait.getAttribute('src'), /heroine-[^/]+\.webp$/);
      await homePortrait.evaluate(img => img.decode());
      await returningPage.locator('#nova-home-settings').click();
      assert.equal(
        await returningPage.locator('.nova-saved-portrait-preview').getAttribute('src'),
        savedPortrait,
        'The old portrait must remain available in NOVA settings',
      );
      await returningContext.close();
    }

    // Image Studio retains the prompt and separate AI/local photo entry points.
    await page.locator('.nova-assistant-tile[data-go="image"]').click();
    await page.locator('.nova-image-studio').waitFor();
    assert.equal(await page.locator('#image-advanced,#image-composer,#nova-director,#image-seed').count(),0,'Advanced controls must be removed, not hidden');
    assert.ok(await page.locator('#image-prompt').isVisible());
    assert.ok(await page.locator('.nova-image-studio label:has(#image-reference-file)').isVisible(),'AI reference picker must be visible');
    assert.ok(await page.locator('.nova-image-studio label:has(#local-photo-file)').isVisible(),'Local editor picker must be visible');
    assert.ok(await page.locator('#generate-image').isVisible());
    await page.locator('#studio-prompt-tools summary').click();
    await page.locator('#image-prompt').fill('Замок з текстом NOVA');
    await page.locator('[data-prompt-preset="cover"]').click();
    const enhanced=await page.locator('#image-prompt').inputValue();
    assert.ok(enhanced.endsWith('Замок з текстом NOVA'));
    await page.locator('[data-prompt-preset="cover"]').click();
    assert.equal(await page.locator('#image-prompt').inputValue(),enhanced);
    await page.locator('#undo-image-prompt').click();
    assert.equal(await page.locator('#image-prompt').inputValue(),'Замок з текстом NOVA');
    await page.locator('#enhance-image-prompt').click();
    assert.ok((await page.locator('#image-prompt').inputValue()).endsWith('Замок з текстом NOVA'));
    await page.locator('#image-prompt').fill('');
    await page.locator('#studio-prompt-tools summary').click();
    assert.equal(await page.locator('#studio-provider').inputValue(),'cloudflare','Default generation must not open Puter billing');
    assert.equal(await page.locator('#studio-cloud-mode').inputValue(),'economy');
    await page.locator('#image-prompt').fill('Гірський пейзаж на світанку');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Image Studio must not overflow horizontally');
    if(width===393){
      const waitForImage=async()=>{
        await page.locator('#generate-image:enabled').waitFor();
        await page.locator('.generated-image img').waitFor();
        await page.locator('.generated-image img').evaluate(el=>el.decode());
      };
      const mockImage=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;return canvas.toDataURL('image/png');});
      // Exercise the local editor in a real mobile browser without any AI request.
      await page.locator('#local-photo-file').setInputFiles({name:'local.png',mimeType:'image/png',buffer:Buffer.from(mockImage.split(',')[1],'base64')});
      const editor=page.locator('.nova-local-photo-editor[open]');
      await editor.waitFor();
      assert.ok(await editor.locator('canvas').isVisible());
      await editor.locator('[data-rotate]').click();
      await editor.locator('[data-crop]').selectOption('9:16');
      await editor.locator('[data-undo]').click();
      assert.equal(await editor.locator('[data-crop]').inputValue(),'original');
      await editor.locator('[data-filter]').selectOption('mono');
      assert.equal(await editor.locator('[data-filter]').inputValue(),'mono');
      await editor.locator('[data-adjust="sharpness"]').focus();
      await editor.locator('[data-adjust="sharpness"]').press('End');
      assert.equal(await editor.locator('[data-adjust="sharpness"]').inputValue(),'100');
      await editor.locator('[data-reset]').click();
      assert.equal(await editor.locator('[data-filter]').inputValue(),'original');
      assert.equal(await editor.locator('[data-adjust="sharpness"]').inputValue(),'0');
      await editor.locator('[data-before]').click();
      assert.equal(await editor.locator('[data-before]').getAttribute('aria-pressed'),'true');
      await editor.locator('[data-close]').click();
      await editor.waitFor({state:'detached'});
      const imageRequests=[];
      await page.evaluate(source=>{
        window.__puterTest={remaining:1000000,calls:[]};
        window.puter={auth:{isSignedIn:()=>true,getMonthlyUsage:async()=>({allowanceInfo:{remaining:window.__puterTest.remaining}})},ai:{txt2img:async(prompt,options)=>{window.__puterTest.calls.push({prompt,options});return {src:source};}}};
      },mockImage);
      await page.route('**/api/image',route=>{imageRequests.push(route.request().postDataJSON());return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({image:mockImage,seedApplied:true})});});
      // Exercise explicitly selected Puter before exhausting its mocked quota.
      await page.locator('#studio-provider').selectOption('puter');
      // Text generation must start without a confirmation dialog.
      const unexpectedDialogs=[];
      const onUnexpectedDialog=async d=>{unexpectedDialogs.push(d.message());await d.dismiss();};
      page.on('dialog',onUnexpectedDialog);
      await page.locator('#image-prompt').fill('Квадратна обкладинка 3 на 3 Dark Angel Dark');
      await page.locator('#generate-image').click();
      await waitForImage();
      page.off('dialog',onUnexpectedDialog);
      assert.deepEqual(unexpectedDialogs,[],'Text generation must not open a confirmation dialog');
      const puterCalls=await page.evaluate(()=>window.__puterTest.calls);
      assert.equal(puterCalls.length,1);
      assert.equal(puterCalls[0].prompt,'Квадратна обкладинка 3 на 3 Dark Angel Dark');
      assert.deepEqual(puterCalls[0].options,{model:'gpt-image-2.6-sunburst',quality:'medium',ratio:{w:1,h:1},test_mode:false});
      assert.match(await page.locator('.generated-image .notice:not(#image-autosave-status)').innerText(),/GPT Image 2.6 Sunburst/);
      assert.equal(await page.locator('.generated-image img').evaluate(el=>el.naturalWidth),16,'Puter image must retain original dimensions');
      assert.equal(imageRequests.length,0,'Puter must not call Cloudflare');
      assert.match(await page.locator('#studio-provider-status .nova-provider-status-row').filter({hasText:'Puter'}).textContent(),/Остання генерація успішна/);
      assert.ok(await page.locator('.download-image').isVisible());
      assert.ok(await page.locator('#save-image-concept').isVisible());
      assert.match(await page.locator('#image-autosave-status').innerText(),/Автоматично збережено/);
      assert.ok(await page.locator('#save-image-concept').isDisabled());
      await page.locator('.generated-image .nova-prompt-tools summary').click();
      await page.locator('[data-image-variation="lighting"]').click();
      assert.match(await page.locator('#image-prompt').inputValue(),/Варіація:.*освітлення/);
      assert.ok((await page.locator('#image-prompt').inputValue()).endsWith('Квадратна обкладинка 3 на 3 Dark Angel Dark'));
      assert.equal(await page.evaluate(()=>window.__puterTest.calls.length),1,'Preparing a variation must not spend quota');
      await page.locator('#image-prompt').fill('Квадратна обкладинка 3 на 3 Dark Angel Dark');

      const galleryPage=await context.newPage();
      await galleryPage.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      await galleryPage.goto(url,{waitUntil:'domcontentloaded'});
      await galleryPage.locator('.nova-assistant-tile[data-go="library"]').click();
      await galleryPage.locator('[data-gallery-download]').first().waitFor();
      assert.equal(await galleryPage.locator('[data-gallery-download]').count(),1,'Generated image survives fresh page');
      await galleryPage.locator('#gallery-import').setInputFiles({name:'restored.png',mimeType:'image/png',buffer:Buffer.from(mockImage.split(',')[1],'base64')});
      await galleryPage.locator('[data-gallery-download]').nth(1).waitFor();
      assert.match(await galleryPage.locator('.library').innerText(),/restored.png/);
      // Test real browser gallery filtering, persistent favorites, export and restore.
      const importedCard=galleryPage.locator('.saved').filter({hasText:'restored.png'});
      await importedCard.locator('[data-gallery-favorite]').click();
      await importedCard.locator('[data-gallery-favorite][aria-pressed="true"]').waitFor();
      await galleryPage.reload({waitUntil:'domcontentloaded'});
      await galleryPage.locator('.nova-assistant-tile[data-go="library"]').click();
      await galleryPage.locator('[data-gallery-favorite][aria-pressed="true"]').waitFor();
      await galleryPage.locator('#gallery-favorites').click();
      assert.equal(await galleryPage.locator('[data-gallery-download]').count(),1);
      await galleryPage.locator('#gallery-search').fill('restored.png');
      await galleryPage.locator('#gallery-search-form').getByRole('button',{name:'Знайти'}).click();
      assert.equal(await galleryPage.locator('[data-gallery-download]').count(),1);
      const downloadPromise=galleryPage.waitForEvent('download');
      await galleryPage.locator('#gallery-backup').click();
      const download=await downloadPromise;
      const backup=JSON.parse(await readFile(await download.path(),'utf8'));
      assert.equal(backup.format,'nova-image-library');
      assert.equal(backup.items.length,1);
      assert.equal(backup.items[0].favorite,true);
      assert.equal(backup.items[0].text,'restored.png');
      const restored={...backup.items[0],id:'restore-e2e-copy',text:'restored-copy.png'};
      backup.items.push(restored);
      galleryPage.once('dialog',d=>d.accept());
      await galleryPage.locator('#gallery-restore').setInputFiles({name:'NOVA-Library.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
      await galleryPage.getByText('Відновлено: 1 · уже існують: 1.',{exact:true}).waitFor();
      await galleryPage.locator('#gallery-clear-search').click();
      await galleryPage.locator('#gallery-favorites').click();
      assert.equal(await galleryPage.locator('[data-gallery-download]').count(),3);
      assert.match(await galleryPage.locator('.library').innerText(),/restored-copy.png/);
      await galleryPage.close();
      // Editing the previous image only attaches a local reference; no request until confirmed.
      await page.locator('#edit-generated-image').click();
      await page.locator('.reference-preview').waitFor();
      assert.equal(await page.evaluate(()=>window.__puterTest.calls.length),1);
      await page.locator('#image-prompt').fill('Заміни фон на троянди');
      page.once('dialog',d=>d.accept());
      await page.locator('#generate-image').click();
      await waitForImage();
      const edit=await page.evaluate(()=>window.__puterTest.calls.at(-1));
      assert.match(edit.prompt,/Заміни фон на троянди/);
      assert.match(edit.options.input_images[0],/^data:image\/jpeg;base64,/);
      assert.deepEqual(edit.options.ratio,{w:1,h:1});
      assert.equal(imageRequests.length,0);
      await page.locator('#clear-image-reference').click();
      const priorImage=await page.locator('.generated-image img').getAttribute('src');
      await page.evaluate(()=>{window.__puterTest.remaining=0;});
      await page.locator('#image-prompt').fill('Гірський пейзаж на світанку');
      await page.locator('#generate-image').click();
      await page.locator('#generate-cloud-image').waitFor();
      assert.equal(await page.evaluate(()=>window.__puterTest.calls.length),2,'Exhausted quota must not send another request');
      assert.equal(imageRequests.length,0,'Fallback must require a separate click');
      assert.match(await page.locator('#studio-provider-status .nova-provider-status-row').filter({hasText:'Puter'}).textContent(),/нестачу квоти/);
      assert.equal(await page.locator('.generated-image img').getAttribute('src'),priorImage,'Quota failure must preserve the previous image');
      await page.locator('#generate-cloud-image').click();
      await waitForImage();
      assert.equal(imageRequests[0].prompt,'Гірський пейзаж на світанку');
      assert.equal(imageRequests[0].novaFocus,'auto');
      assert.equal(imageRequests[0].strictPrompt,true);
      assert.equal(imageRequests[0].smartArt,false);
      assert.equal(imageRequests[0].cloudMode,'economy');
      assert.equal(await page.locator('#image-prompt').inputValue(),'Гірський пейзаж на світанку');
      await page.locator('#generate-image').click();
      await page.locator('#generate-cloud-image').waitFor();
      await page.locator('#generate-cloud-image').click();
      await waitForImage();
      assert.equal(imageRequests[1].prompt,imageRequests[0].prompt,'Repeat must not duplicate builder text');
      assert.ok(await page.locator('.download-image').isVisible());
      await page.unroute('**/api/image');
      await page.route('**/api/image',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({image:mockImage,title:'Dark Angel Dark',poster:true,aspectRatio:'1:1',seedApplied:false})}));
      await page.locator('#image-prompt').fill('Кіберпанк готівки та індустріал Денс 3 на 3 додай текст Dark Angel Dark');
      await page.locator('#generate-image').click();
      await page.locator('#generate-cloud-image').waitFor();
      await page.locator('#generate-cloud-image').click();
      await waitForImage();
      const rendered=await page.locator('.generated-image img').evaluate(async el=>{
        await el.decode();const canvas=document.createElement('canvas');canvas.width=el.naturalWidth;canvas.height=el.naturalHeight;
        const ctx=canvas.getContext('2d');ctx.drawImage(el,0,0);
        const pixels=ctx.getImageData(60,790,960,270).data;
        let bright=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]>210&&pixels[i+1]>180&&pixels[i+2]>210)bright++;
        return {width:canvas.width,height:canvas.height,bright};
      });
      assert.equal(rendered.width,1080);assert.equal(rendered.height,1080);
      assert.match(await page.locator('.generated-image .notice:not(#image-autosave-status)').innerText(),/1:1/);
      assert.ok(rendered.bright>500,'Exact-title overlay must visibly appear in final PNG');
      // Exercise the complete Horde workflow with mock API responses, not live quota.
      const hordeId='12345678-1234-1234-1234-123456789abc';
      const hordeCalls=[];
      let hordeDone=true;
      await page.route('https://aihorde.net/api/v2/**',async route=>{
        const req=route.request(),path=new URL(req.url()).pathname,method=req.method();
        const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, DELETE, OPTIONS','access-control-allow-headers':'apikey, client-agent, content-type'};
        if(method==='OPTIONS')return route.fulfill({status:204,headers});
        hordeCalls.push({path,method,body:method==='POST'?req.postDataJSON():null});
        const result=method==='POST'?{id:hordeId}:method==='DELETE'?{}:path.includes('/check/')?{done:hordeDone,queue_position:3}:{generations:[{img:mockImage.split(',')[1],state:'ok',model:'Mock SD'}]};
        return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(result)});
      });
      await page.locator('#studio-provider').selectOption('horde');
      await page.locator('#image-prompt').fill('Гірське озеро');
      page.once('dialog',d=>d.accept());
      await page.locator('#generate-image').click();
      await page.locator('#horde-progress').waitFor();
      await waitForImage();
      assert.match(await page.locator('.generated-image .notice:not(#image-autosave-status)').innerText(),/AI Horde/);
      assert.match(await page.locator('#image-autosave-status').innerText(),/Автоматично збережено/);
      assert.equal(hordeCalls[0].body.nsfw,false);
      assert.equal(hordeCalls[0].body.source_image,undefined);
      const keptImage=await page.locator('.generated-image img').getAttribute('src');
      hordeDone=false;
      page.once('dialog',d=>d.accept());
      await page.locator('#generate-image').click();
      await page.getByText('Запит прийнято. Очікую в черзі…',{exact:true}).waitFor();
      await page.locator('#horde-cancel').click();
      await page.getByText('Генерацію AI Horde скасовано.',{exact:true}).waitFor();
      assert.ok(hordeCalls.some(c=>c.method==='DELETE'));
      assert.equal(await page.locator('.generated-image img').getAttribute('src'),keptImage);
      await page.unroute('https://aihorde.net/api/v2/**');

      await page.unroute('**/api/image');
    }
    // Image Studio uses the generic navigation, whose icon contributes to the accessible name.
    const imageHomeButton=page.locator('.app-shell > nav button[data-go="home"]');
    assert.equal(await imageHomeButton.count(),1,'Image Studio must have a single home navigation button');
    assert.equal(await imageHomeButton.locator('small').innerText(),'Головна');
    await imageHomeButton.click();
    await page.locator('.nova-assistant-home').waitFor();

    // Check the chat with an isolated mock API (no production traffic).
    await page.route('**/api/chat', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Тестова відповідь NOVA.'})}));
    await page.locator('.nova-assistant-tile[data-go="chat"]').click();
    await page.locator('.nova-refined-chat').waitFor();
    const openTools=async()=>{if(!(await page.locator('#nova-chat-toolbox').evaluate(el=>el.open)))await page.locator('#nova-chat-settings').click();};
    const closeTools=async()=>{if(await page.locator('#nova-chat-toolbox').evaluate(el=>el.open))await page.locator('#nova-close-chat-settings').click();};
    assert.equal(await page.locator('#nova-chat-toolbox').evaluate(e=>e.open),false,'Settings should be closed by default');
    assert.equal(await page.locator('.nova-chat-dock #nova-chat-toolbox').count(),0,'Tools must not occupy the composer');
    await openTools();
    assert.ok(await page.locator('#nova-research').isVisible(),'Research toggle must remain available');
    assert.ok(await page.locator('#nova-chat-memory-slot .personal-memory-panel').isVisible(),'Memory controls must remain available');
    await closeTools();
    await page.locator('#chat-input').fill('Привіт, NOVA');
    await page.locator('#chat-form button[type="submit"], #chat-form .nova-chat-send').click();
    await page.locator('.message.nova .message-body p').filter({hasText:'Тестова відповідь NOVA.'}).waitFor();
    if(width===393){
      await page.evaluate(()=>{
        navigator.clipboard.writeText=async text=>{window.__copiedReply=text;};
      });
      const reply=page.locator('.message.nova').filter({hasText:'Тестова відповідь NOVA.'});
      const copy=reply.getByRole('button',{name:'Копіювати відповідь',exact:true});
      assert.equal(await copy.locator('svg').count(),1);
      assert.equal((await copy.textContent()).trim(),'');
      await copy.click();
      assert.equal(await page.evaluate(()=>window.__copiedReply),'Тестова відповідь NOVA.');
      assert.equal(await reply.locator('.nova-copy-status').textContent(),'Скопійовано');
    }
    const chatLayout=await page.evaluate(()=>{
      const composer=document.querySelector('#chat-form').getBoundingClientRect();
      const nav=document.querySelector('.app-shell > nav').getBoundingClientRect();
      const messages=document.querySelector('.nova-refined-chat .messages').getBoundingClientRect();
      return {composerTop:composer.top,composerBottom:composer.bottom,navTop:nav.top,navBottom:nav.bottom,messagesBottom:messages.bottom,messagesHeight:messages.height,width:document.documentElement.scrollWidth};
    });
    assert.ok(chatLayout.composerBottom<=chatLayout.navTop+1,'Chat composer overlaps navigation');
    assert.ok(chatLayout.navBottom<=height+2,'Chat navigation falls below screen');
    assert.ok(chatLayout.messagesBottom<=chatLayout.composerTop+1 && chatLayout.messagesHeight>0,'Chat messages overlap composer');
    assert.ok(chatLayout.width<=width+1,'Chat horizontal overflow');
    await page.locator('#nova-chat-history-toggle').click();
    assert.ok(await page.locator('#nova-chat-history').isVisible(),'Chat history must be accessible');
    await page.locator('#nova-chat-history-toggle').click();

    await openTools();
    await page.locator('#nova-open-chat-theme').click();
    const themeDialog=page.locator('#nova-theme-dialog');
    await themeDialog.waitFor();
    await themeDialog.locator('[data-preset="neon"]').click();
    await themeDialog.locator('[data-save]').click();
    await themeDialog.waitFor({state:'detached'});
    await closeTools();
    assert.equal(await page.locator('.nova-refined-chat .nova-message-stage').getAttribute('data-theme'),'neon');
    await page.locator('.app-shell > nav').getByRole('button',{name:'Головна',exact:true}).click();
    assert.equal(await page.locator('.nova-chat-wallpaper').count(),0,'Chat wallpaper must never appear on home');
    await page.locator('.nova-assistant-tile[data-go="chat"]').click();
    assert.equal(await page.locator('.nova-refined-chat .nova-message-stage').getAttribute('data-theme'),'neon','Theme must survive re-render');
    await openTools();
    await page.locator('#nova-open-chat-theme').click();

    const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;const ctx=canvas.getContext('2d');ctx.fillStyle='#5b307d';ctx.fillRect(0,0,16,16);return canvas.toDataURL('image/png').split(',')[1];});
    await themeDialog.locator('input[type=file]').setInputFiles({name:'wallpaper.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await themeDialog.locator('[data-preset="custom"][aria-pressed="true"]').waitFor();
    await themeDialog.locator('[data-save]').click();
    await themeDialog.waitFor({state:'detached'});
    await closeTools();
    assert.equal(await page.locator('.nova-refined-chat .nova-message-stage').getAttribute('data-theme'),'custom');
    assert.match(await page.locator('.nova-refined-chat .nova-chat-wallpaper').evaluate(e=>e.style.backgroundImage),/data:image\/jpeg;base64,/);
    await openTools();
    await page.locator('#nova-open-chat-theme').click();
    await themeDialog.locator('[data-reset]').click();
    await themeDialog.locator('[data-save]').click();
    await themeDialog.waitFor({state:'detached'});
    await closeTools();
    assert.equal(await page.locator('.nova-refined-chat .nova-message-stage').getAttribute('data-theme'),'gothic');
    await page.screenshot({path:'layout-checks/chat-'+width+'x'+height+'.png',fullPage:true});
    console.log('chat '+width+'x'+height,JSON.stringify(chatLayout));

    await page.locator('#chat-input').fill('Мене звати Іван');
    await page.locator('.nova-chat-send').click();
    await page.locator('[data-save-name]').waitFor();
    assert.ok(!(await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-memory')||'[]'))).includes('Мене звати Іван'),'No automatic memory save');
    await page.locator('[data-save-name]').click();
    assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-memory')||'[]'))).includes('Мене звати Іван'),'Confirmed name must persist');
    await page.locator('#nova-chat-new').click();
    assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-memory')||'[]'))).includes('Мене звати Іван'),'Name survives new chat');

    await openTools();
    await page.locator('.personal-memory-panel > summary').click();
    await page.locator('#memory-auto').check();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-auto-memory'))),true);
    await closeTools();
    await page.locator('#chat-input').fill('Я люблю рок');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova').filter({hasText:'Збережено в особистій пам’яті'}).waitFor();
    assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-memory')||'[]'))).includes('Я люблю рок'));
    await page.locator('#nova-chat-new').click();
    assert.ok((await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-memory')||'[]'))).includes('Я люблю рок'));

    await openTools();
    await page.locator('.personal-memory-panel > summary').click();
    await page.locator('#nova-personal-profile > summary').click();
    await page.locator('[data-profile-option="humor"]').selectOption('witty');
    await page.locator('#nova-project-name').fill('NOVA');
    await page.locator('#nova-project-goal').fill('Персональна помічниця');
    await page.locator('#nova-project-progress').fill('Перевірити пам’ять');
    await page.locator('[data-project-save]').click();
    const profile=await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-profile-v1')));
    assert.equal(profile.humor,'witty');
    assert.equal(profile.projects[0].name,'NOVA');
    assert.equal(profile.activeProject,profile.projects[0].id);
    await closeTools();
    await page.locator('#nova-chat-new').click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-personal-profile-v1'))),profile);
    const requestPromise=page.waitForRequest(r=>r.url().endsWith('/api/chat')&&r.method()==='POST');
    await page.locator('#chat-input').fill('Продовжимо роботу');
    await page.locator('.nova-chat-send').click();
    const request=await requestPromise;
    assert.deepEqual(request.postDataJSON().personalProfile,profile);
    await page.locator('.nova-chat-send').waitFor({state:'visible'});

    await page.locator('.nova-chat-send').waitFor({state:'visible'});
    await page.waitForFunction(()=>!document.querySelector('.nova-chat-send')?.disabled);
    await page.locator('.app-shell > nav').getByRole('button',{name:'Головна',exact:true}).click();
    await page.evaluate(data=>localStorage.setItem('nova-character-photo-LUNA',JSON.stringify(data)),'data:image/png;base64,'+png);
    await page.locator('.nova-assistant-tile[data-go="characters"]').click();
    assert.equal(await page.locator('.nova-character-card').count(),4);
    for(const name of ['NOVA','LUNA','NYX','VEX']){
      const portrait=page.locator('.nova-character-card-art img[alt="'+name+'"]');
      await portrait.waitFor();
      assert.ok((await portrait.getAttribute('src')).endsWith('/characters/'+name.toLowerCase()+'.jpg'),'Bundled '+name+' portrait');
      await portrait.evaluate(img=>img.decode());
      assert.deepEqual(await portrait.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[name==='VEX'?865:864,1536]);
      assert.ok(await portrait.evaluate(img=>{
        const art=img.parentElement.getBoundingClientRect();
        const copy=img.closest('.nova-character-card').querySelector('.nova-character-card-copy').getBoundingClientRect();
        const poster=img.getBoundingClientRect();
        return Math.abs(art.top-copy.top)<1 && Math.abs(art.height-poster.height)<1 &&
          Math.abs(poster.height-poster.width*img.naturalHeight/img.naturalWidth)<1;
      }),'Portrait aligns with the heading and fills its frame without cropping');
      await page.locator('[data-character-view="'+name+'"]').click();
      const preview=page.locator('.nova-character-portrait-dialog');
      const image=preview.locator('img');
      await image.evaluate(img=>img.decode());
      assert.equal(await image.getAttribute('src'),await portrait.getAttribute('src'));
      assert.deepEqual(await preview.evaluate(dialog=>[dialog.clientWidth,dialog.clientHeight]),[width,height]);
      assert.equal(await image.evaluate(img=>getComputedStyle(img).objectFit),'contain');
      await preview.getByRole('button',{name:'Закрити'}).click();
    }
    const lunaToggle=page.locator('[data-character-photo-toggle="LUNA"]');
    await page.locator('.nova-character-card').filter({has:lunaToggle}).locator('summary').click();
    await lunaToggle.click();
    await page.locator('.nova-character-card-art img[alt="LUNA"][src^="data:image/png;base64,"]').waitFor();
    await page.locator('.nova-character-card').filter({has:lunaToggle}).locator('summary').click();
    await lunaToggle.click();
    await page.locator('.nova-character-card-art img[alt="LUNA"][src$="/characters/luna.jpg"]').waitFor();
    assert.match(await page.locator('.nova-character-card').filter({hasText:'LUNA'}).innerText(),/Suno/);
    const novaChatId=await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-active-conversation')));
    await page.locator('[data-character-photo="LUNA"]').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.locator('.nova-character-card-art img[alt="LUNA"][src^="data:image/jpeg;base64,"]').waitFor();
    if(width===393){
      const portraitPage=await context.newPage();
      await portraitPage.route('**/*', route=>new URL(route.request().url()).origin===url?route.continue():route.abort());
      await portraitPage.goto(url,{waitUntil:'domcontentloaded'});
      await portraitPage.locator('.nova-assistant-tile[data-go="characters"]').click();
      await portraitPage.locator('.nova-character-card-art img[alt="LUNA"][src^="data:image/jpeg;base64,"]').waitFor();
      portraitPage.once('dialog',d=>d.accept());
      await portraitPage.locator('#import-portraits').setInputFiles({name:'NOVA-portraits.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'nova-portraits',version:1,portraits:{NYX:'data:image/png;base64,'+png}}))});
      await portraitPage.locator('.nova-character-card-art img[alt="NYX"][src^="data:image/png;base64,"]').waitFor();
      assert.ok(await portraitPage.locator('.nova-character-card-art img[alt="LUNA"][src^="data:image/jpeg;base64,"]').isVisible(),'Partial restore must not erase other portraits');
      await portraitPage.close();
    }
    await page.locator('[data-character="LUNA"]').click();
    assert.notEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-active-conversation'))),novaChatId);
    assert.match(await page.locator('.nova-chat-portrait').getAttribute('src'),/^data:image\/jpeg;base64,/);
    assert.equal(await page.locator('.nova-chat-title h2').textContent(),'LUNA');
    assert.equal(await page.locator('.message.nova .nova-message-author').last().textContent(),'LUNA');
    assert.ok(await page.locator('.nova-character-avatar').count()>=2);
    const lunaRequest=page.waitForRequest(r=>r.url().endsWith('/api/chat')&&r.method()==='POST');
    await page.locator('#chat-input').fill('Розкажи щось цікаве');
    await page.locator('.nova-chat-send').click();
    const lunaPayload=(await lunaRequest).postDataJSON();
    assert.equal(lunaPayload.persona.name,'LUNA');
    assert.ok(lunaPayload.personalMemory.includes('Мене звати Іван'));
    await page.waitForFunction(()=>!document.querySelector('.nova-chat-send')?.disabled);
    assert.equal(await page.locator('.message.nova .nova-message-author').last().textContent(),'LUNA');
    await page.locator('#clear-persona').click();
    assert.equal(await page.locator('.nova-chat-title h2').textContent(),'NOVA AI');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-active-conversation'))),novaChatId);
    assert.equal(await page.locator('.message.nova .nova-message-author').last().textContent(),'NOVA','NOVA returns to its original conversation');
    await page.locator('#nova-chat-history-toggle').click();
    assert.match(await page.locator('#nova-chat-history > b').innerText(),/NOVA/);
    assert.ok(!(await page.locator('#nova-chat-history').innerText()).includes('Розкажи щось цікаве'));
    const lunaChat=await page.evaluate(()=>JSON.parse(localStorage.getItem('nova-conversations')).find(c=>c.persona?.name==='LUNA'));
    assert.ok(lunaChat.messages.some(m=>m.speaker==='LUNA'));

    await page.locator('.app-shell > nav').getByRole('button',{name:'Головна',exact:true}).click();
    await page.locator('.nova-assistant-tile[data-go="characters"]').click();
    await page.locator('[data-character="VEX"]').click();
    assert.equal(await page.locator('.nova-chat-dock #nova-voice-feedback').count(),0);
    assert.equal(await page.locator('.active-persona #nova-voice-feedback').count(),1);
    const stageBefore=await page.locator('.nova-message-stage').boundingBox();
    await page.evaluate(()=>{
      window.Worker=class {postMessage(){this.onmessage?.({data:{type:'status',message:'Озвучую VEX: 1 / 1'}});}terminate(){}};
    });
    await openTools();
    await page.locator('.nova-chat-voice-settings > summary').click();
    await page.locator('#nova-vex-local-voice').check();
    assert.equal(await page.locator('.messages').getByRole('button',{name:'🔊 Озвучити',exact:true}).count(),0);
    assert.ok(await page.locator('#nova-speech-reply option').count());
    await page.locator('#nova-speak-reply').click();
    assert.equal(await page.locator('#nova-chat-toolbox').evaluate(dialog=>dialog.open),false);
    await page.locator('#nova-vex-stop').waitFor({state:'visible'});
    assert.equal(await page.locator('#nova-voice-feedback').textContent(),'Готую звук…');
    const stageDuring=await page.locator('.nova-message-stage').boundingBox();
    assert.ok(Math.abs(stageBefore.height-stageDuring.height)<=1,'Voice status must not shrink messages');
    await page.locator('#nova-vex-stop').click();
    assert.equal(await page.locator('#nova-vex-stop').isVisible(),false);

    // Exercise a complete voice turn through a simulated Android bridge.
    await page.locator('#clear-persona').click();
    await page.evaluate(()=>{
      window.__voiceTest={listens:0,stops:0,spoken:0};
      window.NovaVoice={
        listen(){window.__voiceTest.listens++;},
        stopListening(){window.__voiceTest.stops++;},
        stopSpeaking(){},
        getUkrainianVoices(){return '[]';},
        speakWithVoice(){window.__voiceTest.spoken++;},
        speak(){window.__voiceTest.spoken++;}
      };
    });
    await openTools();
    await page.locator('.nova-chat-voice-settings > summary').click();
    await page.locator('#voice-conversation').click();
    await closeTools();
    await page.waitForFunction(()=>window.__voiceTest.listens===1);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nova-native-voice',{detail:{type:'recognition-result',value:'Перевірка голосового діалогу'}})));
    await page.waitForFunction(()=>window.__voiceTest.spoken===1);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nova-native-voice',{detail:{type:'speech-end'}})));
    await page.waitForFunction(()=>window.__voiceTest.listens===2);
    // Interrupt a pending voice response before the model returns.
    await page.locator('#chat-voice-mode').click();
    let releaseVoice;
    const heldVoice=new Promise(resolve=>{releaseVoice=resolve;});
    await page.route('**/api/chat',async route=>{
      await heldVoice;
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Запізніла відповідь, яку не можна озвучити.'})}).catch(()=>{});
    },{times:1});
    const pendingVoice=page.waitForRequest(request=>request.url().includes('/api/chat')&&request.method()==='POST');
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nova-native-voice',{detail:{type:'recognition-result',value:'Розкажи про далекі галактики'}})));
    await pendingVoice;
    await page.locator('#voice-room-start').filter({hasText:'Перебити'}).click();
    try{await page.waitForFunction(()=>window.__voiceTest.listens===3);}
    finally{releaseVoice();}
    assert.equal(await page.evaluate(()=>window.__voiceTest.spoken),1,'Interrupted answer must not be spoken');
    assert.doesNotMatch(await page.locator('.voice-room-transcript').innerText(),/Запізніла відповідь, яку не можна озвучити/);

    await page.locator('.app-shell > nav button[data-go="home"]').filter({has:page.locator('small').filter({hasText:/^Головна$/})}).click();
    assert.ok(await page.evaluate(()=>window.__voiceTest.stops>0),'Leaving chat stops microphone');
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('nova-native-voice',{detail:{type:'recognition-result',value:'Запізніла фраза'}})));
    assert.equal(await page.evaluate(()=>window.__voiceTest.listens),3);

    await page.locator('.nova-assistant-tile[data-go="chat"]').click();
    const requests=[];
    await page.route('**/api/chat',route=>{
      const data=route.request().postDataJSON();requests.push(data);
      return data.stream
        ?route.fulfill({status:200,contentType:'text/event-stream',body:'data: [DONE]\n\n'})
        :route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Резервна відповідь.'})});
    });
    await page.locator('#chat-input').fill('750 доларів поділити на 4');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'187,50 USD'}).waitFor();
    assert.equal(requests.length,0,'Simple math must not use a network request');
    const replies=await page.locator('.message.nova').count();
    await page.locator('#chat-input').fill('Розкажи про океан');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'Резервна відповідь.'}).waitFor();
    assert.deepEqual(requests.map(r=>r.stream),[true,false]);
    assert.equal(await page.locator('.message.nova').count(),replies+1,'Retry must not create a duplicate reply');

    let visionPayload;
    await page.route('**/api/vision',route=>{
      visionPayload=route.request().postDataJSON();
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Фіолетовий квадрат.'})});
    });
    await openTools();
    await page.locator('#nova-chat-file').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.locator('#nova-chat-photo-preview').waitFor({state:'visible'});
    assert.match(await page.locator('#nova-chat-photo-preview').getAttribute('src'),/^data:image\/jpeg;base64,/);
    assert.equal(visionPayload,undefined,'Selecting a photo must not transmit it');
    await closeTools();
    assert.match(await page.locator('#nova-tool-indicator').innerText(),/test\.png/);
    await page.locator('#chat-input').fill('Що на фото?');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'Фіолетовий квадрат.'}).waitFor();
    assert.equal(visionPayload.question,'Що на фото?');
    assert.deepEqual(Object.keys(visionPayload).sort(),['image','question']);

    await page.route('**/api/vision',route=>route.abort('failed'),{times:1});
    await openTools();
    await page.locator('#nova-chat-file').setInputFiles({name:'retry.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await page.locator('#nova-chat-photo-preview').waitFor({state:'visible'});
    await closeTools();
    await page.locator('#chat-input').fill('Повтори аналіз');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova').last().getByText(/VISION_REQUEST_FAILED/).waitFor();
    assert.match(await page.locator('.message.nova').last().innerText(),/api\/vision/);
    await openTools();
    await page.locator('#nova-chat-photo-preview').waitFor({state:'visible'});
    assert.match(await page.locator('#nova-chat-attachment').innerText(),/retry\.png/);
    const failedPhoto=await page.locator('#nova-chat-photo-preview').getAttribute('src');
    await closeTools();
    await page.locator('#chat-input').fill('Повтори аналіз фото');
    await page.locator('.nova-chat-send').click();
    await page.waitForFunction(()=>!document.querySelector('.nova-chat-send')?.disabled);
    assert.equal(visionPayload.question,'Повтори аналіз фото');
    assert.equal(visionPayload.image,failedPhoto,'Retry must reuse the selected photo');
    assert.match(await page.locator('.message.nova').last().innerText(),/Фіолетовий квадрат/);
    assert.equal(await page.locator('#nova-chat-photo-preview').isVisible(),false);

    assert.equal(requests.length,2,'Photo must not go to ordinary text model');

    await openTools();
    await page.locator('#nova-chat-file').setInputFiles({name:'test.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docxFixture()});
    await page.locator('#nova-chat-attachment').filter({hasText:'Файл: test.docx'}).waitFor();
    assert.equal(requests.length,2,'Selecting Word must not send text until requested');
    await closeTools();
    await page.locator('#chat-input').fill('Підсумуй документ');
    await page.locator('.nova-chat-send').click();
    await page.waitForFunction(()=>!document.querySelector('.nova-chat-send')?.disabled);
    assert.equal(requests.at(-1).attachment.kind,'docx');
    assert.match(requests.at(-1).attachment.text,/Сума: 750 доларів/);
    assert.equal(requests.at(-1).attachment.truncated,false);

    const beforePdf=requests.length;
    await openTools();
    await page.locator('#nova-chat-file').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:pdfFixture()});
    await page.locator('#nova-chat-attachment').filter({hasText:'прочитано 2 із 2 сторінок'}).waitFor({timeout:60000});
    assert.equal(requests.length,beforePdf,'Selecting PDF must not send document contents');
    await closeTools();
    await page.locator('#chat-input').fill('Яка сума в PDF?');
    await page.locator('.nova-chat-send').click();
    await page.waitForFunction(()=>!document.querySelector('.nova-chat-send')?.disabled);
    const attachment=requests.at(-1).attachment;
    assert.equal(attachment.kind,'pdf');
    assert.match(attachment.text,/\[Сторінка 1\]\s*NOVA test document/);
    assert.match(attachment.text,/\[Сторінка 2\]\s*Total: 750 USD/);
    assert.equal(attachment.pageCount,2);
    assert.equal(attachment.truncated,false);

    const beforeStyle=requests.length;
    await openTools();
    await page.locator('#nova-chat-memory-slot .personal-memory-panel > summary').click();
    await page.locator('#nova-personal-profile > summary').click();
    await page.locator('#nova-auto-style').check();
    await closeTools();
    await page.locator('#chat-input').fill('Надалі відповідай стисло');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'Збережено побажання щодо стилю'}).waitFor();
    assert.equal(requests.length,beforeStyle,'Learning a style preference does not call AI');
    await page.locator('#nova-chat-new').click();
    await page.locator('#chat-input').fill('Розкажи про космос');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'Резервна відповідь.'}).waitFor();
    assert.equal(requests.at(-1).personalProfile.autoStyle,true);
    assert.equal(requests.at(-1).personalProfile.learnedStyle.detail,'short');

    await openTools();
    await page.locator('#nova-chat-memory-slot .personal-memory-panel > summary').click();
    await page.locator('#memory-input').fill('Працюю над NOVA Memory');
    await page.locator('#memory-form button[type="submit"]').click();
    await page.locator('#memory-category').selectOption('projects');
    await page.locator('#memory-search').fill('nova memory');
    assert.match(await page.locator('#memory-items').innerText(),/Працюю над NOVA Memory/);
    await page.locator('#memory-search').fill('not-found-test');
    assert.match(await page.locator('#memory-items').innerText(),/Немає відповідних нотаток/);
    await page.locator('#memory-search').fill('');
    await page.locator('#memory-category').selectOption('all');
    const downloaded=page.waitForEvent('download');
    await page.locator('#memory-export').click();
    assert.match((await downloaded).suggestedFilename(),/^NOVA-memory-.*\.json$/);
    page.once('dialog',d=>d.accept());
    await page.locator('#memory-import').setInputFiles({name:'nova-memory.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'nova-memory',version:1,notes:['Люблю джаз','Мене звати Петро']}))});
    await page.locator('#memory-status').filter({hasText:'Додано: 1'}).waitFor();
    assert.match(await page.locator('#memory-items').innerText(),/Люблю джаз/);
    assert.doesNotMatch(await page.locator('#memory-items').innerText(),/Мене звати Петро/);
    await closeTools();
    await page.locator('#nova-chat-new').click();
    await page.locator('#chat-input').fill('Продовжимо NOVA Memory');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'Резервна відповідь.'}).waitFor();
    assert.ok(requests.at(-1).personalMemory.includes('Працюю над NOVA Memory'));
    assert.ok(!requests.at(-1).personalMemory.includes('Люблю джаз'),'Unrelated preferences not sent');

    await openTools();
    await page.locator('#nova-research').check();
    await closeTools();
    await page.route('**/api/chat',async route=>{
      const request=route.request().postDataJSON();
      assert.equal(request.research,true);
      await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Знайдено заголовок новини [1].',sources:[{title:'Тестова новина',url:'https://example.com/news',provider:'GDELT',date:'2026-12-06',dateKind:'indexed'},{title:'Unsafe link',url:'javascript:alert(1)'}]})});
    });
    await page.locator('#chat-input').fill('Новини: Київ');
    await page.locator('.nova-chat-send').click();
    await page.locator('.nova-sources').last().waitFor();
    assert.equal(await page.locator('.nova-sources a').last().getAttribute('href'),'https://example.com/news');
    assert.match(await page.locator('.nova-sources').last().innerText(),/Індексація: 2026-12-06/);
    assert.doesNotMatch(await page.locator('.nova-sources').last().innerText(),/Unsafe link/);

    const exportMenu=page.locator('.message.nova .nova-export-answer').last();
    await exportMenu.locator('summary').click();
    const wordDownload=page.waitForEvent('download');
    await exportMenu.getByRole('button',{name:'Word (.docx)',exact:true}).click();
    assert.match((await wordDownload).suggestedFilename(),/^NOVA-\d+\.docx$/);
    await page.route('**/api/chat',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'| Назва | Сума |\n| --- | --- |\n| Товар | 187,50 |'})}));
    await page.locator('#chat-input').fill('Створи таблицю');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova .nova-answer-content').filter({hasText:'187,50'}).last().waitFor();
    const excelMenu=page.locator('.message.nova .nova-export-answer').last();
    await excelMenu.locator('summary').click();
    const excelDownload=page.waitForEvent('download');
    await excelMenu.getByRole('button',{name:'Excel (.xlsx)',exact:true}).click();
    assert.match((await excelDownload).suggestedFilename(),/^NOVA-\d+\.xlsx$/);

    const pdfDownload=page.waitForEvent('download',{timeout:60000});
    await excelMenu.getByRole('button',{name:'PDF (.pdf)',exact:true}).click();
    assert.match((await pdfDownload).suggestedFilename(),/^NOVA-\d+\.pdf$/);

    const pdfResult=await page.evaluate(async()=>{
      const root=new URL('./pdf-runtime/',document.baseURI);
      // Use the same locally bundled browser writer and PDF.js reader as the application.
      const make=globalThis.pdfMake;
      if(!make)throw Error('PDF export runtime not loaded');
      const bytes=await make.createPdf({content:['Українська мова: ї, є, ґ, і.'],defaultStyle:{font:'Roboto'}}).getBuffer();
      const pdfjs=await import(root.href+'build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=root.href+'build/pdf.worker.mjs';
      const task=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWasm:false});
      try{const doc=await task.promise;const p=await doc.getPage(1);return (await p.getTextContent()).items.map(i=>i.str).join(' ');}
      finally{await task.destroy();}
    });
    assert.match(pdfResult,/Українська мова: ї, є, ґ, і\./);

    await page.locator('.app-shell > nav').getByRole('button',{name:'Головна',exact:true}).click();
    await page.locator('.nova-assistant-tile[data-go="work"]').click();
    await page.locator('#work-task').fill('Порівняй два документи');
    await page.locator('#work-files').setInputFiles([
      {name:'one.txt',mimeType:'text/plain',buffer:Buffer.from('First fact')},
      {name:'two.txt',mimeType:'text/plain',buffer:Buffer.from('Second fact')}
    ]);
    assert.equal(await page.locator('#work-task').inputValue(),'Порівняй два документи');
    let workPayload;
    await page.route('**/api/chat',route=>{
      workPayload=route.request().postDataJSON();
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Порівняння готове.'})});
    });
    page.once('dialog',d=>d.accept());
    await page.locator('#execute-work-task').click();
    await page.locator('.work-plan').filter({hasText:'Порівняння готове.'}).waitFor();
    assert.equal(workPayload.stream,false);
    assert.match(workPayload.attachment.text,/First fact/);
    assert.match(workPayload.attachment.text,/Second fact/);
    assert.match(await page.locator('#work-status').innerText(),/Оригінальні файли не змінено/);
    const workDownload=page.waitForEvent('download');
    await page.locator('[data-work-export="docx"]').click();
    assert.match((await workDownload).suggestedFilename(),/^NOVA-\d+\.docx$/);
    await page.locator('#create-work-plan').click();
    await page.locator('.work-plan').filter({hasText:'Порівняння готове.'}).waitFor();
    assert.equal(workPayload.attachment,undefined);
    assert.doesNotMatch(workPayload.messages[0].content,/First fact|Second fact/);

    const previousPayload=workPayload;
    await page.locator('details').filter({has:page.getByText('Локальні інструменти (без AI)',{exact:true})}).locator('summary').click();
    await page.locator('#work-search').fill('fact');
    await page.locator('[data-local-work="search"]').click();
    await page.locator('.work-plan').filter({hasText:'Збігів у прочитаному тексті: 2'}).waitFor();
    assert.equal(workPayload,previousPayload,'Local search must not call AI');
    await page.locator('details').filter({has:page.getByText('Локальні інструменти (без AI)',{exact:true})}).locator('summary').click();
    await page.locator('[data-local-work="combine"]').click();
    await page.locator('.work-plan').filter({hasText:'First fact'}).waitFor();
    assert.match(await page.locator('.work-plan').innerText(),/Second fact/);
    assert.equal(workPayload,previousPayload);

    await page.locator('.app-shell > nav button[data-go="home"]').filter({has:page.locator('small').filter({hasText:/^Головна$/})}).click();
    await page.locator('.nova-assistant-home').waitFor({state:'visible'});
    await page.locator('.nova-assistant-tile[data-go="chat"]').click();
    await page.locator('#nova-chat-new').click();
    let routedPayload;
    await page.route('**/api/chat',route=>{
      routedPayload=route.request().postDataJSON();
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'Готовий результат.'})});
    });
    await page.locator('#chat-input').fill('Знайди в інтернеті Київ');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova').last().getByText('Інструмент: Інтернет-пошук',{exact:true}).waitFor();
    assert.equal(routedPayload.research,true);
    await page.locator('#chat-input').fill('Створи документ Word');
    await page.locator('.nova-chat-send').click();
    await page.locator('.nova-export-answer summary').last().filter({hasText:'Зберегти: Документ Word'}).waitFor();
    assert.equal(routedPayload.research,false);
    const oldPayload=routedPayload;
    await page.locator('#chat-input').fill('Знайди в інтернеті мій пароль');
    await page.locator('.nova-chat-send').click();
    await page.locator('.message.nova').last().getByText(/Не виконую інтернет-пошук/).waitFor();
    assert.equal(routedPayload,oldPayload,'Blocked research must not send a request');

    await page.locator('.app-shell > nav button[data-go="home"]').filter({has:page.locator('small').filter({hasText:/^Головна$/})}).click();
    await page.locator('.nova-assistant-tile[data-go="work"]').click();
    await page.locator('#work-task').fill('Підготуй звіт про космос');
    await page.locator('#work-pipeline > summary').click();
    await page.locator('#work-pipeline-topic').fill('Космос');
    await page.locator('#work-pipeline-kind').selectOption('docx');
    let discoveryBody;
    await page.route('**/api/work-research',route=>{
      discoveryBody=route.request().postDataJSON();
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'ok',sources:[{title:'Космос',provider:'Wikipedia',url:'https://uk.wikipedia.org/?curid=1',text:'Довідковий витяг'}]})});
    });
    await page.route('**/api/chat',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'# Звіт про космос\nМатеріал [1].'})}));
    page.once('dialog',d=>d.accept());
    await page.locator('#run-work-pipeline').click();
    await page.locator('#download-prepared-work').waitFor();
    assert.deepEqual(discoveryBody,{topic:'Космос'});
    assert.match(await page.locator('#work-pipeline-steps').innerText(),/Створення файла: готово/);
    assert.match(await page.locator('.work-plan').innerText(),/https:\/\/uk.wikipedia.org/);
    const preparedDownload=page.waitForEvent('download');
    await page.locator('#download-prepared-work').click();
    assert.match((await preparedDownload).suggestedFilename(),/^NOVA-\d+\.docx$/);
    await context.close();
  }
} finally {
  if(browser) await browser.close();
  server.kill();
}
