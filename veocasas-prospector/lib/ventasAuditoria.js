import { Timestamp } from '@google-cloud/firestore';
import { db } from './firebase.js';

// Qué cambió en las ventas del CRM entre un momento anterior y ahora (por ejemplo, para ver qué pisó una carga
// de la planilla). Lee la colección como estaba en `antes` (lectura en el tiempo de Firestore: hasta 1 hora atrás,
// o hasta 7 días si el proyecto tiene la recuperación a un momento dado activada) y la compara con la actual.
// restaurar: ids de ventas a las que se les devuelven los campos que tenían en `antes` (solo esos campos).
const IGNORAR = new Set(['importado_planilla']);
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export async function auditarVentas({ antes, desde, restaurar = [], campos = null, aplicar = false }) {
  const d = db();
  const res = { antes, cambiadas: [], editadasEnElCRM: [], restauradas: [], error: null };
  const ahora = await d.collection('ventas').get();

  // ventas editadas desde el CRM (Editar venta) después de `desde`: lo deja el CRM en ultima_modificacion
  if (desde) for (const doc of ahora.docs) {
    const um = doc.data().ultima_modificacion;
    if (um?.fecha && um.fecha >= desde) res.editadasEnElCRM.push({ id: doc.id, inmobiliaria: doc.data().inmobiliaria, ...um });
  }

  // avisos de pago ("Avisar que pagó") sin cobrar y sin la fecha del aviso
  res.avisosSinFecha = ahora.docs.flatMap(doc => {
    const v = doc.data();
    const pagos = Array.isArray(v.cuotas_detalle) && v.cuotas_detalle.length ? v.cuotas_detalle.map(c => ({ ...c, cobrado: c.pagada })) : [{ ...v, numero: 1 }];
    return pagos.filter(p => p.gestionado && !p.gestionado_en && !p.cobrado).map(p => `${v.inmobiliaria} · cuota ${p.numero}`);
  });

  if (!antes) return res;
  let previas;
  try {
    const readTime = Timestamp.fromDate(new Date(antes));
    previas = await d.runTransaction(t => t.get(d.collection('ventas')), { readOnly: true, readTime });
  } catch (e) {
    res.error = String(e.message || e);
    return res;
  }
  const porId = new Map(previas.docs.map(x => [x.id, x.data()]));
  for (const doc of ahora.docs) {
    const v = doc.data(), p = porId.get(doc.id);
    if (!p) { res.cambiadas.push({ id: doc.id, inmobiliaria: v.inmobiliaria, nueva: true }); continue; }
    const cambios = {};
    for (const k of new Set([...Object.keys(p), ...Object.keys(v)]))
      if (!IGNORAR.has(k) && !igual(p[k], v[k])) cambios[k] = [p[k] ?? null, v[k] ?? null];
    if (Object.keys(cambios).length) res.cambiadas.push({ id: doc.id, inmobiliaria: v.inmobiliaria, fecha_inicio: v.fecha_inicio, cambios });
  }

  if (restaurar.length) {
    const b = d.batch();
    for (const id of restaurar) {
      const p = porId.get(id), x = res.cambiadas.find(c => c.id === id);
      if (!p || !x?.cambios) continue;
      const patch = {};
      for (const k of Object.keys(x.cambios)) if (!campos || campos.includes(k)) patch[k] = p[k] ?? null;
      res.restauradas.push({ id, inmobiliaria: x.inmobiliaria, campos: Object.keys(patch) });
      if (aplicar && Object.keys(patch).length) b.set(d.collection('ventas').doc(id), patch, { merge: true });
    }
    if (aplicar) await b.commit();
  }
  return res;
}
