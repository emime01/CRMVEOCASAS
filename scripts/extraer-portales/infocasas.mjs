const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('https://www.infocasas.com.uy/inmobiliarias', { waitUntil: 'networkidle', timeout: 60000 });
  await p.waitForTimeout(5000);
  // Scroll completo para activar lazy load de todos los acordeones
  for (let i = 0; i < 10; i++) {
    await p.evaluate(() => window.scrollBy(0, window.innerHeight));
    await p.waitForTimeout(600);
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(1000);
  const data = await p.evaluate(() => {
    const items = [];
    // Dos caminos: link con containerLink + hijo con img (tiene alt) o con span vacío (nombre en URL slug)
    document.querySelectorAll('a.containerLink[href*="/inmobiliarias/perfil/"]').forEach(a => {
      const href = a.href;
      // nombre: primero del alt de img, si no está, del slug de la URL
      let nombre = '';
      const img = a.querySelector('img');
      if (img && img.alt) nombre = img.alt.trim();
      if (!nombre) {
        const m = href.match(/\/perfil\/[0-9]+-(.+?)(?:\/|$)/);
        if (m) nombre = m[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      }
      if (nombre) items.push({ nombre, url: href });
    });
    const vistos = new Set();
    return items.filter(x => { if (vistos.has(x.url)) return false; vistos.add(x.url); return true; });
  });
  console.log('Total inmobiliarias en InfoCasas:', data.length);
  console.log('Primeras 10:');
  data.slice(0, 10).forEach(d => console.log(` - ${d.nombre}`));
  console.log('Últimas 5:');
  data.slice(-5).forEach(d => console.log(` - ${d.nombre}`));
  fs.writeFileSync('/home/user/CRMVEOCASAS/src/data-infocasas.json', JSON.stringify({
    portal: 'infocasas',
    nombre: 'InfoCasas',
    fecha_extraccion: new Date().toISOString(),
    total: data.length,
    inmobiliarias: data,
  }, null, 2));
  console.log('Guardado en src/data-infocasas.json');
  await b.close();
})();
