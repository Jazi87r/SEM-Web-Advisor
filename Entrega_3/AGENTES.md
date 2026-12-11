# SEM-Web-Advisor · Entrega 2

**Web Semántica y Agentes Inteligentes · Politécnico Colombiano Jaime Isaza Cadavid**

Este paquete incluye la infraestructura de la primera entrega. A partir de una URL y una temática, tres agentes obtienen un diagnóstico semántico, visual y de mantenimiento. La respuesta HTTP devuelve el mismo informe JSON-LD que queda guardado en MongoDB.

## Ejecutar una auditoría

Extraiga este ZIP en su propia carpeta y abra PowerShell junto a `docker-compose.yml`. Se requiere Docker Desktop con contenedores Linux e internet para la primera construcción. Si la entrega 1 sigue activa, ejecute `docker compose down` desde su carpeta. Ambos paquetes usan el mismo nombre de proyecto y los mismos volúmenes.

```powershell
docker compose up -d --build --wait
Invoke-RestMethod http://127.0.0.1:8000/salud
$datos = @{ url = 'http://127.0.0.1:8000/ejemplos/salud.html'; tematica = 'Salud' }
$informe = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/auditar -ContentType 'application/json' -Body ($datos | ConvertTo-Json)
$informe | ConvertTo-Json -Depth 12
```

En Postman use **POST**, dirección `http://127.0.0.1:8000/auditar`, **Body → raw → JSON**. El cuerpo para la muestra universitaria es:

```json
{"url":"http://127.0.0.1:8000/ejemplos/educacion.html","tematica":"EducacionUniversitaria"}
```

Para auditar una página externa, sustituya la URL por una página HTTP(S) pública. El puerto 8000 pertenece al endpoint interno de esta entrega.

## Prueba integral y evidencia

```powershell
docker compose exec -T agentes python pruebas/motores.py
docker compose exec -T agentes python pruebas/verificar.py
docker compose logs --no-color agentes | Select-String 'TX request|RX request|TX inform|RX inform'
docker compose exec mongo mongosh SemWeb --quiet --eval 'db.Auditorias.find({}, {_id:1,site:1,result:1}).sort({fecha:-1}).limit(3).toArray()'
```

La prueba invoca el endpoint tres veces, coteja cada respuesta completa con el documento leído por su identificador en `Auditorias` y espera HTTP 422 para una temática desconocida. Cada ejecución crea tres auditorías nuevas. En los logs, un mismo UUID debe aparecer en las dos solicitudes del coordinador y las dos respuestas. El orden de llegada de los especialistas puede variar.

| Página y temática | Evidencia que debe observarse | Clasificación de diseño esperada |
|---|---|---|
| `salud.html` · Salud | Hospital cubre MedicalOrganization por herencia. RDFa aporta Physician, JSON-LD aporta MedicalWebPage y la hoja CSS enlazada contiene los colores de la regla. | Apropiado · 86,67 |
| `educacion.html` · EducacionUniversitaria | CollegeOrUniversity, Course y WebPage cubren los tres requisitos. El color coincide, pero la primera fuente declarada es Papyrus. | Aceptable · 52,33 |
| `incompleta.html` · Salud | Faltan las tres entidades. Hay una imagen sin alt, una paleta distante y una fuente fuera de la regla. | Inadecuado · 15,00 |

Para detener el proyecto conservando el historial, ejecute `docker compose down`.

## Cómo trabajan los tres agentes

| Agente SPADE | Trabajo y resultado |
|---|---|
| AgenteGateway · coordinador@localhost | Valida la temática, descarga una sola muestra del HTML y las hojas CSS, asigna un UUID y envía dos mensajes FIPA-ACL `request` concurrentes. Recibe ambos informes, los consolida y confirma la escritura antes de devolver HTTP 201. |
| AgenteSemantico · semantico@localhost | BeautifulSoup extrae el marcado. RDFLib consulta las entidades exigidas por la ontología y recorre `rdfs:subClassOf`. Devuelve las entidades presentes y faltantes, la evidencia por formato y las recomendaciones para los hallazgos. |
| AgenteDiseno · diseno@localhost | Analiza las declaraciones CSS con tinycss2. Evalúa colores y fuentes con scikit-fuzzy. También calcula el grado de urgencia del mantenimiento a partir de la descarga del HTML y los errores del analizador HTML5. |

Los tres agentes viven en procesos distintos del servicio `agentes` para que los mensajes pasen por Prosody. El servicio comparte el espacio de red de `xmpp` y se autentica con los JID `@localhost`. En cada petición ambos especialistas leen la misma muestra temporal, identificada por UUID. Un límite de 25 segundos impide que una respuesta ausente bloquee al coordinador. Los mensajes tardíos se descartan por su identificador. Un error de un especialista produce HTTP 502, un tiempo agotado produce 504 y una indisponibilidad de MongoDB produce 503. Una auditoría completa genera un único documento.

## Interpretación de los resultados

**Semántica.** El perfil formal y la lista exigida por la regla deben coincidir. El extractor reconoce tipos Schema.org en bloques JSON-LD, arreglos y `@graph`, así como `typeof` con vocabulario o prefijos RDFa. En este proyecto, `og:type=website` aporta evidencia genérica de `WebPage`. `og:title` se conserva como metadato y no acredita por sí solo una entidad temática. “Faltante” significa que falta evidencia en el HTML descargado. Una imagen con `alt=""` tiene atributo alternativo y puede ser decorativa.

**Diseño.** Cada declaración cromática válida se compara con el color permitido más cercano mediante distancia euclídea RGB. Con tolerancia temática T, la afinidad es `100 × max(0, 1 − distancia/T)`. Se promedian las declaraciones por frecuencia. La afinidad tipográfica es el porcentaje de declaraciones cuya primera familia está permitida. Una señal ausente recibe afinidad cero. Se evalúa el CSS estático del HTML, los estilos en línea y hasta cuatro hojas del mismo origen. La puntuación describe las declaraciones encontradas; la cascada efectiva, las variables CSS y los estilos generados por JavaScript quedan fuera del cálculo.

**Reglas difusas.** Ambos motores usan pertenencias baja, media y alta, mínimo para la conjunción, máximo para la agregación y centroide para la salida. En diseño, una pareja de afinidades altas activa la salida alta, y una pareja baja activa la salida baja. Ambas combinaciones extremas opuestas activan la salida media. Con los perfiles iniciales se obtiene Inadecuado por debajo de 40, Aceptable desde 40 y Apropiado desde 75. Las nueve reglas están en `agentes/difusa.py`.

**Mantenimiento.** Se mide el tiempo de descarga del documento HTML, en segundos, y se cuentan los errores que reporta html5lib. Las entradas se normalizan en los intervalos de 0 a 10 segundos y de 0 a 50 errores. Tiempo alto y muchos errores activan urgencia alta. El centroide se clasifica en Al día, Preventivo o Urgente. La velocidad de red puede modificar este resultado en ejecuciones distintas.

**Persistencia.** El documento contiene `@context`, `@id`, `@type`, `site`, fecha, temática, evidencia, puntuaciones y recomendaciones. `result.status` coincide con el individuo OWL enlazado por `tieneEstado`. El estado es Crítico si el diseño es Inadecuado, el mantenimiento es Urgente o no hay entidades presentes. Es Aceptable si persiste una incidencia de marcado, diseño, accesibilidad o mantenimiento. En los demás casos es Excelente. El esquema JSON-LD usa el vocabulario del proyecto y enlaza URL y fecha con Schema.org.

La infraestructura y la revisión con Protégé se describen en `INFRAESTRUCTURA.md`. Las referencias para la implementación son [SPADE](https://spade-mas.readthedocs.io/en/latest/agents.html), [RDFLib](https://rdflib.readthedocs.io/), [scikit-fuzzy](https://scikit-fuzzy.readthedocs.io/) y [JSON-LD 1.1](https://www.w3.org/TR/json-ld11/).
