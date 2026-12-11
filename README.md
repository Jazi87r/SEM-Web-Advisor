# SEM-Web-Advisor

**Sistema Inteligente de Mantenimiento Web Semántico**
Web Semántica y Agentes Inteligentes · Politécnico Colombiano Jaime Isaza Cadavid · 2026

SEM-Web-Advisor audita una página web según su temática (Salud o Educación universitaria). Tres agentes SPADE que se comunican por XMPP con mensajes FIPA-ACL revisan el marcado semántico contra una ontología OWL, evalúan el diseño y el mantenimiento con lógica difusa (scikit-fuzzy) y guardan el informe en MongoDB como JSON-LD. Un dashboard en Angular, servido detrás de un API Gateway en Express, muestra los resultados y el historial.

## Contenido del repositorio

| Carpeta o archivo | Entrega | Qué contiene |
|---|---|---|
| [`Entrega_1/`](Entrega_1) | 1 · Cimientos (10%) | Docker Compose con MongoDB y Prosody, ontología OWL, reglas temáticas y script de inicialización. |
| [`Entrega_2/`](Entrega_2) | 2 · Núcleo multiagente (15%) | Agentes SPADE, motores semántico y difuso, endpoint FastAPI y persistencia en `Auditorias`. |
| [`Entrega_3/`](Entrega_3) | 3 · Integración total (25%) | API Gateway en Express, dashboard en Angular y los 5 contenedores. **Versión final del proyecto.** |
| [`Manual de usuario SEM-Web-Advisor.pdf`](Manual%20de%20usuario%20SEM-Web-Advisor.pdf) | — | Manual para usuarios no técnicos. |

Cada entrega es autónoma y tiene su propio `README.md` con instrucciones y pruebas. La Entrega 3 contiene el sistema completo.

## Ejecutar el sistema completo

Requisitos: Docker Desktop con contenedores Linux.

```powershell
cd Entrega_3
docker compose up -d --build --wait
```

Abra **http://localhost:8080**. La guía de demostración, la arquitectura y el contrato del API están en [`Entrega_3/README.md`](Entrega_3/README.md).

## Arquitectura

| Capa | Servicio | Tecnología |
|---|---|---|
| Presentación | `frontend` | Angular + TypeScript estricto, servido por Nginx |
| Orquestación | `backend` | Node.js + Express |
| Análisis | `agentes` | Python, SPADE, FastAPI, BeautifulSoup, RDFLib, scikit-fuzzy |
| Mensajería y datos | `xmpp`, `mongo` | Prosody (XMPP) y MongoDB |

Recorrido de una auditoría: Angular → Nginx → Express → AgenteGateway (FastAPI) → AgenteSemantico y AgenteDiseno por XMPP en paralelo → informe JSON-LD en MongoDB → respuesta al panel.
