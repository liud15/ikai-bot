# 🧪 Reporte de Testeo — IKAIBOT

## 📊 Servidores

| Servidor | Región | Ping  | Estado |
|----------|--------|-------|--------|
| us-1     | 🌎 NA  | 42 ms | ✅ OK  |
| us-2     | 🌎 NA  | 55 ms | ✅ OK  |
| eu-1     | 🌍 EU  | 88 ms | ✅ OK  |
| eu-2     | 🌍 EU  | 91 ms | ⚠️ Lag |
| la-1     | 🌎 LA  | 15 ms | ✅ OK  |
| la-2     | 🌎 LA  | 23 ms | ✅ OK  |

---

## 💻 Ejemplo de código

```javascript
const ping = async (server) => {
  const start = Date.now()
  await fetch(server)
  return Date.now() - start
}

console.log(await ping("us-1")) // → 42
```

---

## 🟡 Notas

==Servidor la-1 es el más rápido== con solo 15 ms de latencia.

Este es texto normal y ==esto está resaltado== en amarillo.

> ⚠️ eu-2 tiene latencia elevada, revisar en las próximas horas.

---

*Generado por IKAIBOT* | **v1.8.2**
