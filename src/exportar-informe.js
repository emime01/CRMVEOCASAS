// Exporta un informe de competencia a PDF usando print-to-PDF del navegador: abre una ventana nueva con
// HTML estilado para impresión y dispara window.print(). El usuario elige "Guardar como PDF" en el diálogo.
// No requiere libs externas (jsPDF/pdfmake) y queda mejor visualmente que PDFs generados programáticamente.

const estilos = `
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Helvetica', 'Arial', sans-serif; color: #1a1a1a; font-size: 11pt; line-height: 1.55;
    margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  h1 { font-size: 22pt; font-weight: 800; color: #C0001A; margin: 0 0 4pt; letter-spacing: -0.5px; }
  h2 { font-size: 13pt; font-weight: 700; color: #111; margin: 20pt 0 8pt; border-bottom: 2px solid #C0001A; padding-bottom: 4pt; }
  h3 { font-size: 11pt; font-weight: 700; color: #C0001A; margin: 14pt 0 4pt; text-transform: uppercase; letter-spacing: 0.5px; }
  p { margin: 0 0 8pt; }
  ul, ol { margin: 4pt 0 10pt; padding-left: 18pt; }
  li { margin-bottom: 4pt; }
  a { color: #C0001A; text-decoration: none; word-break: break-all; }
  strong { color: #111; font-weight: 700; }
  .meta { color: #666; font-size: 9pt; margin-bottom: 14pt; border-bottom: 1px solid #E5E5E7; padding-bottom: 10pt; }
  .kpi-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin: 10pt 0 14pt; }
  .kpi { background: #FAFAFA; border: 1px solid #E5E5E7; border-radius: 6pt; padding: 10pt 12pt; text-align: center; page-break-inside: avoid; }
  .kpi-value { font-size: 20pt; font-weight: 800; color: #C0001A; line-height: 1; }
  .kpi-label { font-size: 8.5pt; color: #666; margin-top: 4pt; text-transform: uppercase; letter-spacing: 0.5px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4pt; margin: 4pt 0 10pt; }
  .chip { padding: 3pt 10pt; border-radius: 14pt; font-size: 9pt; font-weight: 600; page-break-inside: avoid; }
  .chip.red { background: #FEE5E8; border: 1px solid #C0001A; color: #C0001A; }
  .chip.green { background: #E8F5E9; border: 1px solid #10B981; color: #10B981; }
  .chip.gray { background: #F3F4F6; border: 1px solid #D1D5DB; color: #4B5563; }
  .texto-ia { background: #FAFAFA; border-left: 3px solid #C0001A; padding: 12pt 14pt; border-radius: 4pt; font-size: 10.5pt; white-space: pre-wrap; }
  .fuentes { background: #FFFDF5; border: 1px solid #F5A623; border-radius: 6pt; padding: 10pt 14pt; margin-top: 14pt; }
  .fuentes ol { font-size: 9pt; margin: 4pt 0 0; }
  .footer { margin-top: 24pt; padding-top: 10pt; border-top: 1px solid #E5E5E7; font-size: 8.5pt; color: #999; text-align: center; }
  .pasada-item { font-size: 9pt; color: #666; margin-bottom: 3pt; }
  .pasada-item strong { color: #C0001A; }
  @media print { button { display: none !important; } }
  .noprint-bar {
    position: sticky; top: 0; background: #C0001A; color: white; padding: 10pt 14pt; z-index: 100;
    display: flex; justify-content: space-between; align-items: center; font-family: 'Helvetica', 'Arial', sans-serif;
  }
  .noprint-bar button {
    background: white; color: #C0001A; border: none; padding: 6pt 14pt; border-radius: 6pt; font-weight: 700; cursor: pointer; font-size: 10pt;
  }
  @media print { .noprint-bar { display: none; } }
`;

// Renderiza Markdown muy simple (##, ###, -, *, listas numeradas) a HTML. Suficiente para nuestros informes.
const mdToHTML = txt => {
  const lineas = (txt || "").split("\n");
  let out = "", lista = [], tipoLista = null;
  const flush = () => {
    if (!lista.length) return;
    const tag = tipoLista === "ol" ? "ol" : "ul";
    out += `<${tag}>` + lista.map(l => `<li>${l}</li>`).join("") + `</${tag}>`;
    lista = []; tipoLista = null;
  };
  for (const raw of lineas) {
    const l = raw.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (/^\s*### /.test(l))      { flush(); out += `<h3>${l.replace(/^\s*### /, "")}</h3>`; }
    else if (/^\s*## /.test(l))  { flush(); out += `<h2>${l.replace(/^\s*## /, "")}</h2>`; }
    else if (/^\s*# /.test(l))   { flush(); out += `<h1>${l.replace(/^\s*# /, "")}</h1>`; }
    else if (/^\s*\d+[.)] /.test(l)) { if (tipoLista && tipoLista !== "ol") flush(); tipoLista = "ol"; lista.push(l.replace(/^\s*\d+[.)] /, "")); }
    else if (/^\s*[-*] /.test(l))    { if (tipoLista && tipoLista !== "ul") flush(); tipoLista = "ul"; lista.push(l.replace(/^\s*[-*] /, "")); }
    else if (l.trim())           { flush(); out += `<p>${l.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`; }
    else                         { flush(); }
  }
  flush();
  return out;
};

const escapa = s => String(s || "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Construye el HTML del informe. `informe` puede ser una sesión viva o un informe guardado.
export const htmlInforme = (informe) => {
  const titulo = informe.titulo || "Informe de competencia";
  const inmos = informe.inmobiliarias || informe.inmobiliariasUnicas || [];
  const comparadas = informe.comparadas || [];
  const noClientes = comparadas.filter(c => !c.cliente);
  const clientes = comparadas.filter(c => c.cliente);
  const fuentes = informe.fuentes || [];
  const pasadas = informe.pasadas || [];
  const texto = informe.texto || informe.ultimoTexto || "";
  const fecha = new Date(informe.creado_el || Date.now()).toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric" });

  const kpis = `
    <div class="kpi-row">
      <div class="kpi"><div class="kpi-value">${inmos.length}</div><div class="kpi-label">Inmobiliarias</div></div>
      <div class="kpi"><div class="kpi-value">${noClientes.length}</div><div class="kpi-label">Potenciales leads</div></div>
      <div class="kpi"><div class="kpi-value">${clientes.length}</div><div class="kpi-label">Ya clientes</div></div>
      <div class="kpi"><div class="kpi-value">${pasadas.length || 1}</div><div class="kpi-label">Pasadas</div></div>
    </div>`;

  const chipsLeads = noClientes.length ? `
    <h2>Potenciales leads a prospectar</h2>
    <p style="font-size:9.5pt;color:#666;">${noClientes.length} inmobiliarias detectadas en el portal que NO figuran en nuestra base.</p>
    <div class="chips">${noClientes.map(c => `<span class="chip red">${escapa(c.nombre)}</span>`).join("")}</div>
  ` : "";

  const chipsClientes = clientes.length ? `
    <h2>Ya son clientes o prospectos</h2>
    <div class="chips">${clientes.map(c => `<span class="chip green">${escapa(c.nombre)} ✓</span>`).join("")}</div>
  ` : "";

  const histPasadas = pasadas.length > 1 ? `
    <h3>Historial de pasadas</h3>
    ${pasadas.map(p => `<div class="pasada-item"><strong>${escapa(p.filtro)}</strong> — +${p.nuevas} inmobiliarias</div>`).join("")}
  ` : "";

  const listaFuentes = fuentes.length ? `
    <div class="fuentes">
      <strong>Fuentes citadas</strong>
      <ol>${fuentes.map(f => `<li><a href="${escapa(f.url)}">${escapa(f.titulo || f.url)}</a></li>`).join("")}</ol>
    </div>
  ` : "";

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${escapa(titulo)}</title><style>${estilos}</style></head>
<body>
<div class="noprint-bar">
  <span>Informe listo — "Guardar como PDF" en el diálogo de impresión</span>
  <button onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
</div>
<h1>${escapa(titulo)}</h1>
<div class="meta">Veo Casas · Inteligencia de competencia · ${fecha}</div>
${kpis}
${chipsLeads}
${chipsClientes}
<h2>Detalle del análisis</h2>
<div class="texto-ia">${mdToHTML(texto)}</div>
${histPasadas}
${listaFuentes}
<div class="footer">Generado automáticamente por el CRM Veo Casas · ${fecha}</div>
</body></html>`;
};

// Abre el informe en una pestaña nueva y dispara el diálogo de impresión. El usuario elige "Guardar como PDF".
export const exportarPDF = (informe) => {
  const html = htmlInforme(informe);
  const w = window.open("", "_blank");
  if (!w) { alert("Permití pop-ups para generar el PDF."); return; }
  w.document.write(html);
  w.document.close();
  // Pequeño delay para que los estilos carguen antes del print
  setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 400);
};
