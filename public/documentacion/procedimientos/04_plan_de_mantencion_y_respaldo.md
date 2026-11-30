# Plan de mantención y respaldo

> Copiado del informe de título de MineSafe. Las referencias a capítulos y anexos son del informe.

## Plan de Mantención

El plan distingue mantención preventiva y correctiva. Lo que entra en la mensualidad del servicio y lo que se cobra aparte se define en el capítulo XIV.

### Mantención preventiva

| **Componente**                                | **Actividades**                                                                                                             | **Frecuencia propuesta**                                     |
|-----------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------|
| Sensores DHT11, MQ-2 y sensor óptico de polvo | Limpieza, revisión de la ventana óptica del sensor de polvo, revisión de lecturas fuera de rango y reemplazo si corresponde | Cada visita (cada 2 meses, supuesto)                     |
| Nodo y gateway                                | Revisión de conexiones, cargador, cable USB, pantalla del nodo, matriz LED y parlante                                        | Cada visita (supuesto)                                       |
| Carcasa                                       | Revisión del estado, la fijación y las aberturas de los sensores                                                            | Cada visita (supuesto)                                       |
| Hora del último reporte                       | Revisión remota del estado de cada dispositivo en el panel                                                                  | Diaria                                           |
| Firmware del nodo y del gateway               | Actualización y corrección de errores. Registro de la versión instalada                                                        | Cuando haya una versión nueva                                |
| Plataforma web y Firebase                     | Revisión de funcionamiento, dependencias y uso del plan                                                                     | Mensual (supuesto)                                           |
| Reglas de seguridad y credenciales            | Revisión de las reglas publicadas y rotación de credenciales                                                                | Mensual y después de cualquier cambio de personal (supuesto) |
| Datos                                         | Respaldo de la base de datos                                                                                                | Mensual (supuesto)                                           |

El modelo de servicio del capítulo XIV considera una visita preventiva cada 2 meses más monitoreo remoto diario. Se eligió ese plazo por la acumulación de polvo sobre el sensor óptico. Las demás frecuencias las definió el grupo. Todas deben confirmarse con los resultados del capítulo XII. Si el MQ-2 se usara para valores cuantitativos, su calibración pasaría a ser una actividad de mantención.

### Mantención correctiva

Una incidencia puede llegar por dos caminos. El cliente detecta el problema y avisa a soporte, o la plataforma muestra un estado anómalo, como un dispositivo desconectado o una lectura inválida, y soporte interviene. El procedimiento es:

1.  Identificar el componente afectado: nodo, sensor, Wi-Fi, enlace ESP-NOW, gateway, Internet, Firebase, plataforma o acceso de usuarios.

2.  Diagnosticar con la revisión remota del estado del dispositivo, su última lectura y su vía de llegada.

3.  Actuar: cambio de configuración, reinicio, actualización, revisión física, reparación o reemplazo del equipo o del sensor.

4.  Repetir la verificación del recorrido completo descrita en 13.2.

5.  Registrar la falla, la causa y la solución.

### Responsables

Durante el prototipo, la mantención la hace el equipo del proyecto: el hardware y los firmwares, el integrante a cargo del hardware, y la plataforma y las reglas, el equipo web. En una implementación comercial, el soporte atendería equipos desconectados, sensores con lecturas anómalas, problemas de configuración, comunicación o acceso, fallas de software y reemplazo de componentes. El modelo del capítulo XIV contempla contratar un técnico a media jornada desde los siete clientes.

Responsables por actividad: visita preventiva, Manuel con otro integrante (desde los siete clientes, el técnico contratado); revisión diaria de la hora del último reporte, Sebastián; firmware del nodo y del gateway, plataforma web y Firebase, Manuel; reglas de seguridad y credenciales, Manuel, con revisión de Sebastián; respaldo mensual de Firebase y primer contacto con el cliente ante una falla, Sebastián; diagnóstico y reparación, Manuel; registro de fallas y bitácora, Alexander.

### Versiones y respaldo

El código de la web y de los firmwares se conserva en el repositorio oficial de GitHub, con su historial. También se respaldaron las referencias publicadas y el historial completo del repositorio. La copia de entrega debe usar archivos de configuración de ejemplo, sin credenciales incrustadas, y las credenciales se gestionan fuera del código compartido.

Los datos de Firebase se exportan una vez al mes y se guardan las últimas 12 exportaciones, más una adicional antes de cada cambio en la plataforma.
