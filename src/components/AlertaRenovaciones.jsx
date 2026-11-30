import { useMemo } from "react";
import { C, fmt } from "../constants";
import { renovaciones } from "../renovaciones";

// Banner visible en el Dashboard para gerencia y vendedores: renovaciones vencidas o por vencer en 30 días.
// Muestra conteo, monto en juego y un botón para ir directo a la pantalla de renovaciones.
export default function AlertaRenovaciones({ sales, currentUser, onVerRenovaciones }) {
  const alerta = useMemo(() => {
    const todas = renovaciones(sales);
    const mias = currentUser.role === "vendedor" ? todas.filter(r => r.venta.ejecutivo === currentUser.id) : todas;
    const urgentes = mias.filter(r => ["vencida", "vence_30"].includes(r.estado));
    return {
      total: urgentes.length,
      vencidas: urgentes.filter(r => r.estado === "vencida").length,
      por_vencer: urgentes.filter(r => r.estado === "vence_30").length,
      monto: urgentes.reduce((a, r) => a + (r.venta.total || 0), 0),
      top: urgentes.slice(0, 3),
    };
  }, [sales, currentUser]);

  if (!alerta.total) return null;

  return (
    <div style={{
      padding: "12px 16px",
      background: alerta.vencidas ? "#FEE5E8" : "#FFF8E1",
      border: `1px solid ${alerta.vencidas ? C.red : "#F5A623"}`,
      borderRadius: 10,
      marginBottom: 16,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      flexWrap: "wrap",
    }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontWeight: 700, color: alerta.vencidas ? C.red : "#6B4800", fontSize: 14 }}>
          {alerta.vencidas > 0 ? "⚠️ Hay renovaciones vencidas" : "⏳ Hay renovaciones por vencer"}
        </div>
        <div style={{ fontSize: 12, color: alerta.vencidas ? C.red : "#6B4800", marginTop: 3 }}>
          {alerta.vencidas > 0 && <span>{alerta.vencidas} vencida{alerta.vencidas !== 1 ? "s" : ""} · </span>}
          {alerta.por_vencer > 0 && <span>{alerta.por_vencer} por vencer en 30 días · </span>}
          <strong>{fmt(alerta.monto)}</strong> en juego.
        </div>
        {alerta.top.length > 0 && (
          <div style={{ fontSize: 11, color: C.gray600, marginTop: 4 }}>
            {alerta.top.map(r => r.venta.inmobiliaria).join(" · ")}{alerta.total > 3 ? ` +${alerta.total - 3} más` : ""}
          </div>
        )}
      </div>
      <button onClick={onVerRenovaciones} style={{
        background: alerta.vencidas ? C.red : "#F5A623",
        color: "white", border: "none", borderRadius: 8, padding: "8px 14px",
        fontWeight: 600, fontSize: 13, cursor: "pointer", flexShrink: 0,
      }}>
        Ver renovaciones →
      </button>
    </div>
  );
}
