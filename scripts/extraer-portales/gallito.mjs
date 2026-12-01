const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  try {
    await p.goto('https://www.gallito.com.uy/inmobiliarias', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(5000);
    // Click repetido en "Más inmobiliarias" hasta que desaparezca
    for (let i = 0; i < 20; i++) {
      const clickOk = await p.evaluate(() => {
        const btn = [...document.querySelectorAll('button, a, div, span')].find(el => /^Más inmobiliarias$/i.test(el.textContent.trim()));
        if (btn) { btn.click(); return true; }
        return false;
      });
      if (!clickOk) break;
      await p.waitForTimeout(1200);
    }
    // Extraer texto de la lista — fondo plano probablemente se mantiene como texto
    const txt = await p.evaluate(() => document.body.innerText);
    // Tomar sección entre "inmobiliarias publican con nosotros" y "Sitios web para inmobiliarias"
    const m = txt.match(/inmobiliarias publican con nosotros\s*([\s\S]*?)(Sitios web para inmobiliarias|Dos formas de)/i);
    if (m) {
      const lineas = m[1].split('\n').map(l => l.trim()).filter(l => l && !/Buscar por nombre|Más inmobiliarias|Cargando/i.test(l));
      console.log('Inmobiliarias (de texto plano):', lineas.length);
      lineas.slice(0, 10).forEach(l => console.log(' - ' + l));
      console.log('...últimas 5:');
      lineas.slice(-5).forEach(l => console.log(' - ' + l));
      fs.writeFileSync('/home/user/CRMVEOCASAS/src/data-gallito.json', JSON.stringify({
        portal: 'gallito', nombre: 'Gallito',
        fecha_extraccion: new Date().toISOString(),
        total: lineas.length,
        inmobiliarias: lineas.map(l => ({ nombre: l })),
      }, null, 2));
      console.log('\nGuardado.');
    } else {
      console.log('No encontré la sección — texto completo:');
      console.log(txt.slice(0, 3500));
    }
  } catch (e) { console.error('Err:', e.message); }
  await b.close();
})();
