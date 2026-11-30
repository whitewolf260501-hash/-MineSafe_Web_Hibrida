# Disponibilidad y continuidad ante fallas

> Copiado del informe de título de MineSafe. Las referencias a capítulos y anexos son del informe.

## Gestión de Disponibilidad

La gestión de disponibilidad busca que las funciones principales del sistema (medir, avisar, mostrar y consultar) estén disponibles cuando se necesitan.

### Funciones locales y remotas

La arquitectura separa lo que ocurre en el nodo de lo que depende de la red.

| **Funciones locales (nodo con energía)**      | **Funciones remotas (requieren red)** |
|-----------------------------------------------|---------------------------------------|
| Lectura de sensores y cálculo de las lecturas | Envío de nuevas lecturas a Firebase   |
| Evaluación de los umbrales guardados en el nodo | Actualización del panel web           |
| Pantalla local                                | Administración y configuración remota |
| Parlante y matriz LED                          | Órdenes remotas sobre la señalización |

Las funciones remotas tienen dos caminos. La vía principal es nodo, Wi-Fi, Firebase y plataforma. La vía de respaldo es nodo, ESP-NOW, gateway, Wi-Fi y Firebase.

En el ensayo de banco, sin Wi-Fi, el nodo siguió midiendo, mostrando datos en pantalla y con la alarma local activa por el gas en crítico. Desde la plataforma, la única forma de callar el parlante con el crítico activo es la orden de apagado (PF-09), y esa orden necesita que el nodo tenga Wi-Fi, porque por el gateway no le llega (PF-10). En terreno, desarmar el nodo con el botón BOOT también lo calla.

### Dependencias

| **Componente** | **Depende de**                               | **Si falla**                                                                       |
|----------------|----------------------------------------------|------------------------------------------------------------------------------------|
| Nodo ESP32     | Alimentación USB desde un cargador enchufado | Se detienen la medición y la alarma de ese nodo.                                   |
| Wi-Fi del nodo | Cobertura de la red local                    | El nodo pasa a enviar por ESP-NOW al gateway.                                      |
| Enlace ESP-NOW | Distancia, obstáculos e interferencias       | Se pierde la vía de respaldo.                                                      |
| Gateway        | Cargador USB enchufado y Wi-Fi               | Se pierde la vía de respaldo. Los nodos con Wi-Fi siguen publicando.               |
| Internet       | Proveedor de conexión                        | La plataforma deja de recibir lecturas nuevas por ambas vías.                      |
| Firebase       | Servicio externo administrado                | No hay almacenamiento, autenticación ni consulta remota.                           |
| Plataforma web | Publicación en GitHub Pages                  | No se puede consultar desde el navegador. Los nodos siguen funcionando en terreno. |

La versión actual no usa servidores propios, gateways duplicados ni monitoreo permanente fuera de las pruebas.

### Metas de disponibilidad

| **SLA**                             | **KPI**         | **Meta**                                                         |
|-------------------------------------|-----------------|------------------------------------------------------------------|
| SLA-01. Disponibilidad              | KPI-01          | 95 % o más durante las ventanas de evaluación controladas        |
| SLA-02. Información actualizada     | KPI-04          | Lectura visible en el panel en 5 s o menos                       |
| SLA-03. Enlace entre nodo y gateway | KPI-02 y KPI-03 | Entrega ESP-NOW de 95 % o más y latencia promedio menor a 500 ms |

Las interrupciones provocadas por la prueba (desconexión, reinicio programado, cambio de hardware) se registran aparte y no se cuentan como falla. Los resultados se conservan aunque una meta no se cumpla, porque el objetivo es conocer los límites del prototipo.

### Cómo se informa una pérdida de disponibilidad

La plataforma distingue un dispositivo desconectado de uno que sigue reportando. Marca «Desconectado» cuando el tiempo transcurrido desde la recepción del último cambio en last_update_server supera el límite previamente configurado. Ese tiempo es de 20 segundos por defecto y lo puede cambiar el Superadministrador, con un mínimo de 5 segundos (KPI-11).

## Gestión de Continuidad

Cuando falla un componente, MineSafe debe seguir funcionando o recuperarse. El plan parte de que el nodo avisa en terreno sin depender de la red y de que la publicación tiene dos caminos.

### Escenarios de falla

| **Escenario**                        | **Qué sigue funcionando**                                    | **Qué se afecta**                                           | **Recuperación y meta**                                                                                |
|--------------------------------------|--------------------------------------------------------------|-------------------------------------------------------------|--------------------------------------------------------------------------------------------------------|
| Falla del Wi-Fi del nodo             | Funciones locales. La lectura sigue llegando por el gateway. | Las órdenes de la web (apagar o encender la alarma) no le llegan por el gateway (PF-10).                | Al volver el Wi-Fi el nodo retoma la vía directa.                                                      |
| Pérdida de Internet                  | Funciones locales y enlace ESP-NOW                           | Envío a Firebase, panel, órdenes y configuración remota     | Reconexión automática si el nodo ya había iniciado con Wi-Fi. Primer reporte válido en 30 s o menos tras restablecer la red (KPI-10, SLA-04). |
| Falla del gateway                    | Funciones locales. Los nodos con Wi-Fi siguen publicando.    | Vía de respaldo                                             | Reiniciar o reemplazar el gateway y repetir la prueba del paso 5 de instalación.                       |
| Reinicio de nodo o gateway           | El resto de los componentes                                  | Interrupción breve del equipo reiniciado                    | El nodo arranca armado y vuelve a publicar. Registrar el tiempo hasta el primer reporte.               |
| Falla de un sensor                   | Los demás sensores y el nodo                                 | Si el DHT11 deja de entregar lecturas, el nodo sigue enviando la última lectura válida de temperatura y humedad       | Revisar la conexión y comprobar que el sensor vuelva a producir lecturas nuevas. Limpiar o reemplazar según corresponda. Referencia: 90 % de lecturas válidas (KPI-05).                 |
| Corte de energía                     | Ninguna función del equipo afectado                          | Todo el equipo. La plataforma lo muestra como desconectado. | Al volver la energía, el equipo se reinicia y vuelve a publicar. Ningún equipo lleva batería.          |
| Falla de Firebase o de la plataforma | Funciones locales de los nodos                               | Consulta remota, autenticación y almacenamiento             | Depende del proveedor. El sistema no tiene respaldo propio.                                            |

Las lecturas tomadas mientras no hay Internet no se guardan para reenviarlas después. La tolerancia a fallas permanentes no forma parte de las metas del prototipo.

### Verificación después de una recuperación

Después de resolver una falla se comprueba el recorrido completo con una lectura identificada:

1.  El nodo está midiendo y su pantalla se actualiza.

2.  La lectura llega a Firebase por la vía directa.

3.  Si se cortó el Wi-Fi del nodo, la lectura llega por el gateway y queda marcada con via_puente = GATEWAY_ISOLATED.

4.  La lectura aparece en el panel en 5 segundos o menos (KPI-04).

5.  El dispositivo vuelve a figurar como conectado.

### Alarma durante una falla

El diseño busca que el parlante, la matriz LED y el aviso en pantalla sigan activos mientras persista la condición crítica, aunque se pierda la comunicación o alguien reconozca la alerta en la web. Reconocer una alerta registra quién la atendió y no reemplaza la actuación en terreno.

Si el nodo recibe la orden APAGAR desde la web, silencia el parlante hasta recibir «ENCENDER» o reiniciarse, aunque el crítico siga activo. La matriz LED sigue parpadeando mientras la lectura esté sobre el umbral crítico. La prueba PF-09 documenta este comportamiento. Cuando la plataforma publica una alerta crítica nueva, envía «ENCENDER» al nodo; si Firebase acepta la orden y el nodo la recibe, la sirena vuelve a sonar y sigue sonando, aunque el gas baje, hasta una nueva orden APAGAR. Un crítico que se mantiene sin generar una alerta nueva no repite la orden. Este comportamiento es un riesgo aceptado, y la recomendación 3 propone revisarlo.

### Mejoras proyectadas

Quedan fuera del funcionamiento garantizado del prototipo: memoria en el gateway para guardar y reenviar lecturas al volver Internet, gateway redundante y alimentación autónoma de los equipos.
