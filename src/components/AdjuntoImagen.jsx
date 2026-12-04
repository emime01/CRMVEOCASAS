import { useRef, useState } from "react";
import { C } from "../constants";
import { comprimirImagen } from "../imagenes";

// Campo de carga de imagen con preview. Guarda base64 comprimido en el prop onChange.
// Uso: <AdjuntoImagen valor={state.captura} onChange={v => setState({...state, captura: v})} obligatorio etiqueta="..."/>
// `valor` puede ser null o { dataUrl, width, height, kb, nombre }.
export default function AdjuntoImagen({ valor, onChange, obligatorio = false, etiqueta = "Captura", hint = "", maxKB = 400 }) {
  const ref = useRef();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const cargar = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCargando(true); setError("");
    try {
      const img = await comprimirImagen(file);
      if (img.kb > maxKB) throw new Error(`La imagen pesa ${img.kb}KB, máximo ${maxKB}KB. Probá con una captura más chica.`);
      onChange(img);
    } catch (err) { setError(err.message || String(err)); }
    setCargando(false);
    if (ref.current) ref.current.value = "";
  };

  const borrar = () => onChange(null);

  return (
    <div>
      <div style={{ fontSize: 12, color: C.gray600, fontWeight: 600, marginBottom: 4 }}>
        {etiqueta}{obligatorio && <span style={{ color: C.red }}> *</span>}
      </div>
      {valor ? (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 8, border: `1px solid ${C.gray200}`, borderRadius: 8, background: C.gray50 }}>
          <img src={valor.dataUrl} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 6, border: `1px solid ${C.gray300}`, cursor: "pointer" }}
            onClick={() => window.open(valor.dataUrl, "_blank")} />
          <div style={{ flex: 1, fontSize: 11, color: C.gray500 }}>
            <div style={{ color: C.gray700, fontWeight: 500 }}>{valor.nombre || "captura.jpg"}</div>
            <div>{valor.width}×{valor.height} · {valor.kb}KB</div>
            <button onClick={borrar} style={{ marginTop: 6, background: "none", border: `1px solid ${C.gray300}`, borderRadius: 6, padding: "3px 10px", cursor: "pointer", fontSize: 11, color: C.red }}>Quitar</button>
          </div>
        </div>
      ) : (
        <>
          <input ref={ref} type="file" accept="image/*" onChange={cargar} disabled={cargando}
            style={{ width: "100%", padding: "8px", border: `1px dashed ${C.gray300}`, borderRadius: 8, fontSize: 12, background: C.white, cursor: cargando ? "wait" : "pointer" }} />
          {hint && <div style={{ fontSize: 10, color: C.gray500, marginTop: 4 }}>{hint}</div>}
          {cargando && <div style={{ fontSize: 11, color: C.gray500, marginTop: 4 }}>Comprimiendo…</div>}
        </>
      )}
      {error && <div style={{ fontSize: 11, color: C.red, marginTop: 4 }}>{error}</div>}
    </div>
  );
}
