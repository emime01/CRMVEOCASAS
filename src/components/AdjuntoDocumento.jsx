import { useRef, useState } from "react";
import { C } from "../constants";
import { leerArchivoBase64 } from "../imagenes";

// Campo de carga de documento (PDF, Word, imagen) hasta 900KB. Guarda base64 en Firestore.
export default function AdjuntoDocumento({ valor, onChange, obligatorio = false, etiqueta = "Documento", hint = "" }) {
  const ref = useRef();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  const cargar = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCargando(true); setError("");
    try {
      const doc = await leerArchivoBase64(file);
      onChange(doc);
    } catch (err) { setError(err.message || String(err)); }
    setCargando(false);
    if (ref.current) ref.current.value = "";
  };

  const icono = valor?.tipo?.startsWith("image/") ? "🖼️" : valor?.tipo === "application/pdf" ? "📄" : "📎";

  return (
    <div>
      <div style={{ fontSize: 12, color: C.gray600, fontWeight: 600, marginBottom: 4 }}>
        {etiqueta}{obligatorio && <span style={{ color: C.red }}> *</span>}
      </div>
      {valor ? (
        <div style={{ display: "flex", gap: 10, alignItems: "center", padding: 10, border: `1px solid ${C.gray200}`, borderRadius: 8, background: C.gray50 }}>
          <span style={{ fontSize: 24 }}>{icono}</span>
          <div style={{ flex: 1, fontSize: 12, minWidth: 0 }}>
            <div style={{ color: C.gray700, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{valor.nombre}</div>
            <div style={{ color: C.gray500, fontSize: 11 }}>{valor.tipo} · {valor.kb}KB</div>
          </div>
          <a href={valor.dataUrl} download={valor.nombre} style={{ fontSize: 11, color: C.red, textDecoration: "none", fontWeight: 600 }}>Ver</a>
          <button onClick={() => onChange(null)} style={{ background: "none", border: "none", color: C.gray400, cursor: "pointer", fontSize: 16 }}>✕</button>
        </div>
      ) : (
        <>
          <input ref={ref} type="file" accept=".pdf,.doc,.docx,image/*" onChange={cargar} disabled={cargando}
            style={{ width: "100%", padding: "8px", border: `1px dashed ${C.gray300}`, borderRadius: 8, fontSize: 12, background: C.white, cursor: cargando ? "wait" : "pointer" }} />
          {hint && <div style={{ fontSize: 10, color: C.gray500, marginTop: 4 }}>{hint}</div>}
          {cargando && <div style={{ fontSize: 11, color: C.gray500, marginTop: 4 }}>Subiendo…</div>}
        </>
      )}
      {error && <div style={{ fontSize: 11, color: C.red, marginTop: 4 }}>{error}</div>}
    </div>
  );
}
