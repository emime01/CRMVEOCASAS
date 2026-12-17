import { db } from './firebase.js';
import { slugNombre } from './normalize.js';

// Estado de las cuotas según el control de cobranza del equipo (Excel de contratos: "9 de 12 facturadas, 7 de 12
// pagadas"). Por cada venta marca facturadas y pagadas las primeras N cuotas, sin tocar ningún otro campo. Si la
// venta no tenía el detalle de cuotas o tenía otra cantidad, lo arma igual que el formulario del CRM.
// Solo marca: nunca desmarca lo que ya se marcó en el CRM; si el CRM tiene más pagadas que el Excel, lo informa.
//
// body {cuotas: [{inmobiliaria, fecha_inicio, num_cuotas?, facturadas, pagadas}]}
const clave = n => slugNombre(n) || String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pad = n => String(n).padStart(2, '0');
const sumarMeses = (iso, n) => {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  const t = a * 12 + (m - 1) + n, anio = Math.floor(t / 12), mes = t % 12 + 1;
  return `${anio}-${pad(mes)}-${pad(Math.min(d, new Date(Date.UTC(anio, mes, 0)).getUTCDate()))}`;
};

function armar(v, nc) {
  const previas = Array.isArray(v.cuotas_detalle) ? v.cuotas_detalle : [];
  if (previas.length === nc) return previas.map(c => ({ ...c }));
  const monto = Math.round((v.total || 0) / nc);
  return Array.from({ length: nc }, (_, i) => {
    const p = previas[i] || {};
    return { ...p, numero: i + 1, fecha: p.fecha || sumarMeses(v.fecha_inicio, i), monto: p.monto && previas.length === nc ? p.monto : monto,
      pagada: p.pagada || false, gestionado: p.gestionado || false, nro_factura: p.nro_factura || '', fecha_pago: p.fecha_pago || '' };
  });
}

export async function marcarCuotas(items, { aplicar = false } = {}) {
  const d = db();
  const snap = await d.collection('ventas').get();
  const ventas = snap.docs.map(doc => ({ doc, v: doc.data() }));
  const res = { aplicado: aplicar, cambiadas: [], sinCambios: [], noEncontradas: [], ambiguas: [], avisos: [] };
  const ops = [];
  const ahora = new Date().toISOString();
  for (const it of items) {
    const k = clave(it.inmobiliaria);
    const delCliente = ventas.filter(({ v }) => clave(v.inmobiliaria) === k);
    let cand = delCliente.filter(({ v }) => v.fecha_inicio === it.fecha_inicio);
    if (!cand.length) cand = delCliente.filter(({ v }) => (v.fecha_inicio || '').slice(0, 7) === (it.fecha_inicio || '').slice(0, 7));
    const etiqueta = `${it.inmobiliaria} · ${it.fecha_inicio}`;
    if (!cand.length) { res.noEncontradas.push(`${etiqueta} (ventas de ese cliente: ${delCliente.map(({ v }) => v.fecha_inicio).join(', ') || 'ninguna'})`); continue; }
    if (cand.length > 1) { res.ambiguas.push(etiqueta); continue; }
    const { doc, v } = cand[0];
    if (v.estado === 'cancelada') { res.avisos.push(`${etiqueta}: está cancelada, no se toca`); continue; }
    const nc = Math.max(1, it.num_cuotas || parseInt(v.num_cuotas) || 1);
    if (nc < 2) { res.avisos.push(`${etiqueta}: es al contado, no se toca`); continue; }
    const cuotas = armar(v, nc);
    const antes = { num_cuotas: parseInt(v.num_cuotas) || 1, pagadas: (v.cuotas_detalle || []).filter(c => c.pagada).length, facturadas: (v.cuotas_detalle || []).filter(c => c.nro_factura || c.facturada).length };
    cuotas.forEach((c, i) => {
      if (i < it.facturadas && !c.nro_factura && !c.facturada) Object.assign(c, { facturada: true, fecha_factura: c.fecha_factura || '' });
      if (i < it.pagadas && !c.pagada) Object.assign(c, { pagada: true, marcada_desde: 'excel_contratos', marcada_en: ahora });
    });
    const despues = { num_cuotas: nc, pagadas: cuotas.filter(c => c.pagada).length, facturadas: cuotas.filter(c => c.nro_factura || c.facturada).length };
    if (antes.pagadas > it.pagadas) res.avisos.push(`${etiqueta}: el CRM tiene ${antes.pagadas} pagadas y el Excel ${it.pagadas}; se dejan las del CRM`);
    if (JSON.stringify(cuotas) === JSON.stringify(v.cuotas_detalle || []) && nc === antes.num_cuotas) { res.sinCambios.push(etiqueta); continue; }
    const cambios = { cuotas_detalle: cuotas, num_cuotas: nc, tipo_pago: 'cuotas' };
    if (nc !== antes.num_cuotas) cambios.metodo_pago = `${v.subtipo_cuotas || 'contrato'} (${nc} cuotas)`;
    res.cambiadas.push({ venta: `${v.inmobiliaria} · ${v.fecha_inicio}`, antes, despues });
    ops.push([doc.ref, cambios]);
  }
  if (aplicar) for (let i = 0; i < ops.length; i += 400) {
    const b = d.batch();
    for (const [ref, data] of ops.slice(i, i + 400)) b.update(ref, data);
    await b.commit();
  }
  return res;
}
