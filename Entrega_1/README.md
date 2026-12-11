# SEM-Web-Advisor · Entrega 1

**Web Semántica y Agentes Inteligentes · Politécnico Colombiano Jaime Isaza Cadavid**

Esta entrega pone en funcionamiento la base de conocimiento del auditor. MongoDB conserva las reglas medibles de dos temáticas y la ontología expresa qué entidades deben describir sus páginas. Prosody proporciona las tres identidades que utilizarán los agentes.

## Iniciar en Windows

Extraiga el ZIP y abra PowerShell en la carpeta que contiene `docker-compose.yml`. Docker Desktop debe estar en modo de contenedores Linux. La primera construcción requiere internet.

```powershell
docker compose up -d --build --wait
docker compose ps
```

Deben aparecer `mongo` y `xmpp` con estado `healthy`. Los datos se guardan en volúmenes. Use `docker compose down` para detener los servicios conservando las cuentas y las reglas.

## Verificar los datos y las identidades

```powershell
docker compose exec mongo mongosh SemWeb --quiet --eval 'db.ReglasTematicas.find({}, {_id:0}).toArray()'
docker compose exec xmpp prosodyctl shell 'user:list("localhost")'
```

Las cuentas son `coordinador@localhost`, `semantico@localhost` y `diseno@localhost`. Para probar una de ellas desde un cliente XMPP local, use servidor `127.0.0.1`, puerto `5222`, STARTTLS y la contraseña de práctica `aula-semweb`. El certificado autofirmado corresponde a `localhost`. La variable `XMPP_PASSWORD` permite elegir la clave antes del primer arranque del volumen.

| Temática en MongoDB | Paleta HEX | Tipografías | Entidades requeridas |
|---|---|---|---|
| Salud | #005B70, #16876F, #FFFFFF | Arial, Verdana | MedicalOrganization, MedicalWebPage, Physician |
| EducacionUniversitaria | #183C70, #B88828, #FFFFFF | Georgia, Arial | CollegeOrUniversity, Course, WebPage |

`mongo/reglas.json` define el contrato de cada documento mediante `tematica`, `paleta`, `tipografias`, `entidadesRequeridas` y `umbrales`. Las paletas y fuentes son criterios elegidos para esta práctica. El umbral de distancia RGB es 115 para Salud y 105 para Educación. Los cortes de clasificación son 40 y 75 puntos. El índice único impide repetir una temática. El inicializador también crea la colección `Auditorias`.

## Explorar la ontología en Protégé

1. Abra `ontologia/mantenimiento_web.owl` en Protégé Desktop mediante **File → Open**.
2. En **Classes**, expanda `BuenasPracticas` para ver `SEO`, `Accesibilidad` y `Rendimiento`. Expanda `Tematica` para ver los perfiles educativo y de salud.
3. En **Individuals by class**, seleccione `Salud` y siga sus relaciones `requiereEntidad`. El descriptor `ExigeMedicalOrganization` contiene el literal `MedicalOrganization`. En el árbol de clases, `Hospital` hereda de esa clase y también satisface ese requisito.
4. Elija **Reasoner → HermiT → Start reasoner**. Compruebe que el razonador no comunica inconsistencia y que no aparecen clases propias bajo `owl:Nothing` en la jerarquía inferida.
5. Inspeccione el individuo `FalloTextoAlternativo`. Su relación `sugiereAccion` conduce a la recomendación sobre imágenes informativas y decorativas. `tieneEstado` vincula los informes con los individuos `Critico`, `Aceptable` y `Excelente`.

Se puede comprobar además la correspondencia entre OWL y MongoDB con `python ontologia/verificar_modelo.py`. La prueba utiliza la biblioteca estándar. La inferencia formal se puede reproducir también desde PowerShell con HermiT y ROBOT.

```powershell
docker run --rm -v "${PWD}:/datos:ro" obolibrary/robot:v1.9.8 robot reason --reasoner HermiT --input /datos/ontologia/mantenimiento_web.owl --output /tmp/clasificada.owl
```

## Archivos de la entrega

| Archivo | Uso |
|---|---|
| `docker-compose.yml` | Servicios, volúmenes y controles de disponibilidad |
| `xmpp/` | Configuración de Prosody, certificado local y alta de las tres cuentas |
| `mongo/init-db.js` | Creación de colecciones, validador, índice único y carga inicial |
| `mongo/reglas.json` | Dos reglas temáticas editables |
| `ontologia/mantenimiento_web.owl` | Ontología OWL en RDF/XML |
| `ontologia/verificar_modelo.py` | Verificación estructural y correspondencia de las entidades |

Referencias técnicas: [Protégé](https://protege.stanford.edu/), [ROBOT reason](https://robot.obolibrary.org/reason), [Prosody](https://prosody.im/doc/prosodyctl) y [MongoDB](https://www.mongodb.com/docs/manual/core/schema-validation/).
