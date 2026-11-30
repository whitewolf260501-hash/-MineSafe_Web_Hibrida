# Plan de implementación e instalación

> Copiado del informe de título de MineSafe. Las referencias a capítulos y anexos son del informe.

El plan de implementación describe cómo se pone en marcha MineSafe y cómo se mantiene operativo una vez instalado: qué disponibilidad debe alcanzar, cómo reacciona ante fallas y cómo se cuidan sus componentes físicos y digitales. Se apoya en la arquitectura de los capítulos VII y X y en las metas del capítulo XI.

MineSafe es un prototipo académico que se evalúa en un ambiente controlado y no en una faena. Por eso este plan fija objetivos de validación y no garantías comerciales. Cuando se describe una instalación en faena, se trata de una proyección para una etapa posterior.

**Etapas de la implementación**

La implementación del prototipo se organiza en cinco etapas, desde la preparación del banco de pruebas hasta la entrega.

| **Etapa**                 | **Trabajo**                                                                                                                                                        | **Comprobación para dar la etapa por cerrada**                                            | **Responsable propuesto** |
|---------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------|---------------------------|
| 1\. Preparar el banco     | Identificar la versión de la web y de los firmwares, preparar cuentas y datos ficticios y las reglas de Firebase. Compilar la web y los firmwares con sus perfiles. | Comprobación de tipos, pruebas automáticas y compilación sin errores. Versión anotada.     | Equipo de desarrollo      |
| 2\. Verificar el nodo     | Confirmar placa, sensores, pantalla y salidas. Encender por USB y revisar el arranque.                                                                             | Evidencia del arranque, de una lectura en pantalla y de la alarma con y sin Wi-Fi.        | Manuel                    |
| 3\. Integrar el gateway   | Comprobar la recepción ESP-NOW, el identificador del nodo y la publicación en /dispositivos/{id}.                                                                  | La misma lectura identificada se ve en el nodo, en el gateway, en Firebase y en el panel. | Manuel y equipo web       |
| 4\. Validar la aplicación | Repetir acceso, permisos por rol y organización, reconocimiento y cierre de alertas y exportación CSV.                                                             | Casos de XII con resultado registrado en el entorno de entrega.                           | Equipo web                |
| 5\. Preparar la entrega   | Revisar el código, la configuración de ejemplo sin credenciales, los manuales y la evidencia de XII.                                                               | Versión de entrega identificada. Los manuales de usuario y de instalación se entregan como documentos aparte.                                  | Grupo                     |

La etapa 1 se completó sobre la versión del código del Anexo A y se ensayó la etapa 4 en el emulador local con datos ficticios.

Manuel es responsable de las etapas 1 a 4, con apoyo de Sebastián en la etapa 1 y de Alexander en la etapa 4. Sebastián es responsable de la etapa 5, con apoyo de Manuel y Alexander. La versión de entrega es la descrita en el Anexo C.

Los videos de banco aportan evidencia parcial para las etapas 2 y 3. El alcance del respaldo por gateway se describe en el capítulo VII (PF-11).

**Instalación en un sitio de prueba o faena (proyección)**

Para una instalación fuera del laboratorio se propone este orden:

1.  Revisar el lugar: puntos a monitorear, enchufe cerca de cada punto, cobertura Wi-Fi y ubicación del gateway dentro del alcance de los nodos.

2.  Registrar la organización, la faena, los sectores, los usuarios y los dispositivos en la plataforma.

3.  Conectar el gateway a la red Wi-Fi con Internet que proporciona el cliente, alimentarlo y comprobar que sale a Internet. Durante la puesta en marcha, comprobar que el nodo y el gateway se comunican por ESP-NOW en el canal utilizado.

4.  Instalar cada nodo, encenderlo y comprobar que su lectura llega al panel por la vía directa.

5.  Cortar solo el Wi-Fi de un nodo y comprobar que su lectura llega por el gateway (via_puente = GATEWAY_ISOLATED).

6.  Probar la alarma local con una lectura de banco y el reconocimiento de la alerta en la web.

7.  Capacitar a los usuarios de la organización y dejar registro de la entrega.

Cada equipo se enchufa con su cargador a la red de 220 V del lugar (capítulo IX). El capítulo XIV estima el costo de instalación en \$219.263 por cliente.

El orden y la duración de estas tareas son estimados y se validarán en la primera instalación.
