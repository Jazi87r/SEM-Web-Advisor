# SEM-Web-Advisor · Entrega 3

**Web Semántica y Agentes Inteligentes · Politécnico Colombiano Jaime Isaza Cadavid**

El panel permite auditar una página, ver qué evidencia encontraron los agentes y consultar diagnósticos anteriores. Cada análisis combina el perfil de la temática, el marcado semántico y el diseño CSS. El informe completo se conserva en MongoDB en formato JSON-LD.

## Abrir el proyecto en Windows

1. Abra Docker Desktop con el motor Linux en marcha. Si está ejecutando la entrega 2, abra PowerShell en la carpeta de esa entrega y ejecute `docker compose down`. Los volúmenes conservan los datos.
2. Extraiga la entrega 3 y abra PowerShell en la carpeta que contiene este README y `docker-compose.yml`.
3. Ejecute:

```powershell
docker compose up -d --build --wait
```

4. Abra **[http://localhost:8080](http://localhost:8080)**. La primera construcción descarga imágenes y dependencias. Las siguientes reutilizan la caché. El navegador carga la aplicación y la fuente desde el propio contenedor.

Para ver los cinco servicios, ejecute `docker compose ps`. Para detenerlos y conservar el historial, use `docker compose down`. El nombre de proyecto y los volúmenes de MongoDB y XMPP coinciden con los de la entrega 2. Los informes de esa entrega aparecen en el historial si se conservan esos volúmenes y se usa el mismo motor Docker. La clave de prueba de XMPP se configura antes de crear las cuentas, como se describe en [INFRAESTRUCTURA.md](INFRAESTRUCTURA.md).

## Demostración para la exposición

| Paso | Acción en el panel | Qué mostrar |
|---|---|---|
| 1 | En **Páginas de prueba**, pulse **Clínica del Río** y después **Iniciar auditoría**. | Diseño **Apropiado**, 86,67/100 y tres entidades presentes. En **Ver evidencia por entidad**, Hospital satisface MedicalOrganization por herencia. |
| 2 | Vuelva al panel y audite **Página incompleta**. | Diseño **Inadecuado**, 15/100. Faltan MedicalOrganization, MedicalWebPage y Physician. Hay una imagen sin atributo alt y recomendaciones de corrección. |
| 3 | Abra **Historial** y pulse **Ver** junto a la primera página. | Reaparece el informe de la misma fecha y con los mismos valores. Express lee el registro almacenado sin iniciar otro análisis. |
| Opcional | Audite **Catálogo universitario**. | Diseño **Aceptable**, 52,33/100. La paleta coincide, pero la primera fuente es Papyrus. |

La puntuación de diseño y el estado general miden cosas distintas. El color del estado general resume diseño, semántica y mantenimiento. Las barras muestran las dos afinidades de entrada. Las dos gráficas difusas dibujan los conjuntos de salida bajo, medio y alto, las zonas de clasificación y la línea del centroide calculado: una para el diseño (Inadecuado, Aceptable, Apropiado) y otra para la urgencia de mantenimiento (Al día, Preventivo, Urgente). El tiempo de descarga se mide en cada ejecución y puede variar. Para probar otra página, introduzca su URL pública HTTP(S) y elija la temática.

## Prueba integral desde Docker

Con el panel en marcha, ejecute:

```powershell
docker compose exec -T backend node pruebas/entrega3.mjs
```

La prueba entra por Nginx, comprueba que se sirve Angular, envía dos auditorías reales al API, compara cada respuesta con su informe recuperado de MongoDB y verifica que ambos aparecen en el historial paginado. Deja dos registros nuevos con sus identificadores. Para ver el intercambio XMPP de cualquiera de ellos:

```powershell
docker compose logs --no-color agentes | Select-String 'TX request|RX inform'
```

Las pruebas del motor y de la segunda entrega siguen disponibles con `docker compose exec -T agentes python pruebas/motores.py` y `docker compose exec -T agentes python pruebas/verificar.py`. Para probar el manejo de errores de Express por separado, ejecute `npm ci` y `npm test` en `backend/` con Node 22.12 o posterior de la rama 22.

## Arquitectura y recorrido de una petición

| Capa | Servicio de Compose | Responsabilidad |
|---|---|---|
| Presentación | `frontend` | Angular y TypeScript estricto. Nginx sirve el panel en el puerto 8080 de la PC y reenvía `/api/` a Express por la red interna. |
| Orquestación | `backend` | Express valida URL y temática, delega el análisis al coordinador Python y consulta MongoDB para el historial. |
| Análisis | `agentes` | FastAPI recibe la petición interna. Tres procesos SPADE coordinan la revisión del mismo HTML y guardan el informe consolidado una sola vez. |
| Mensajería y almacenamiento | `xmpp` y `mongo` | Prosody transporta los mensajes FIPA-ACL. MongoDB conserva `SemWeb.ReglasTematicas` y `SemWeb.Auditorias`. |

Al pulsar **Iniciar auditoría**, Angular envía `POST /api/auditar`. Express consulta el perfil y llama a `http://xmpp:8000/auditar`. La dirección usa el nombre del contenedor XMPP porque el servicio de agentes comparte su espacio de red; el proceso que atiende el puerto 8000 es FastAPI. El coordinador envía dos solicitudes XMPP en paralelo y conserva el JSON-LD antes de responder. Express devuelve HTTP 201 y Angular dibuja el resultado. Abrir un informe desde el historial hace únicamente peticiones GET.

El navegador solo necesita el puerto 8080. El proyecto conserva los puertos locales 5222 y 8000 para las pruebas de las entregas anteriores. MongoDB y Express son accesibles por la red interna de Compose.

## Contrato del API

Todas las rutas siguientes se consultan desde `http://localhost:8080`.

| Método y ruta | Entrada y respuesta |
|---|---|
| `GET /api/tematicas` | Lista las claves de los perfiles registrados en MongoDB. |
| `POST /api/auditar` | Recibe `{"url":"http://127.0.0.1:8000/ejemplos/salud.html","tematica":"Salud"}`. Devuelve el informe JSON-LD completo tras guardarlo. |
| `GET /api/auditorias?limite=10` | Devuelve `elementos` ordenados del más reciente al más antiguo y el cursor `siguiente`. Acepta de 1 a 50 elementos por página. |
| `GET /api/auditorias?limite=10&cursor=…` | Continúa desde el cursor opaco recibido en la página anterior. |
| `GET /api/auditorias/:id` | Recupera el informe JSON-LD de la auditoría. El identificador es el UUID, sin el prefijo `urn:uuid:`. |
| `GET /api/salud` | Confirma que Express puede consultar MongoDB. Compose verifica también los servicios de agentes y XMPP. |

Errores: 400 para JSON o paginación inválidos, 404 para un informe inexistente, 422 para URL, temática o página no auditable, 502 para un fallo del coordinador, 503 para un servicio no disponible y 504 para tiempo agotado. El panel presenta el mensaje al usuario. Si se supera el plazo de la API, el historial permite verificar si los agentes alcanzaron a guardar el informe antes de repetir la solicitud.

## Dónde está el código

| Ruta | Contenido |
|---|---|
| `frontend/src/app/` | Formulario, informe, historial, gráfica difusa (`grafica-difusa.component.ts`), servicio HTTP y modelos TypeScript. |
| `frontend/src/styles.css` | Diseño adaptable, gráficas y estados visuales. |
| `backend/src/aplicacion.js` | Rutas Express, validación, errores y paginación. |
| `backend/pruebas/entrega3.mjs` | Prueba de la aplicación desde la entrada pública. |
| `agentes/` | Coordinador, razonamiento semántico y lógica difusa. |
| `ontologia/`, `mongo/`, `xmpp/` | Ontología OWL, reglas y configuración de la infraestructura. |
| `pruebas/paginas/` | Tres páginas de demostración y una hoja de estilos. |

[Detalle de los agentes y las reglas difusas](AGENTES.md) · [Infraestructura y ontología](INFRAESTRUCTURA.md) · [Angular HttpClient](https://angular.dev/guide/http/setup) · [Express](https://expressjs.com/en/5x/api.html)
