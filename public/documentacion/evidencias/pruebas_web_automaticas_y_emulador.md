# Pruebas de la plataforma web

> Resumen copiado de los anexos A, B y D del informe de título de MineSafe.

## Verificación automatizada (Anexo A)

El registro de ejecución del 17 de noviembre de 2026 identifica la versión del código, el entorno de trabajo, los comandos y la salida de consola. Incluye la comprobación de tipos, la revisión estática de archivos Firebase, las suites de prueba y la compilación.

## Ensayo funcional con datos ficticios (Anexo B)

El ensayo se ejecutó en el navegador con emuladores locales de Firebase Authentication y Realtime Database. El registro identifica los datos de entrada, lo observado y las operaciones que se denegaron. Las capturas y el CSV corresponden solo al entorno de prueba.

| Qué se comprobó | Captura |
|---|---|
| Resultado de ingresar una contraseña incorrecta | [Figura 11](../imagenes/capturas_plataforma_web/fig11_acceso_rechazado.png) |
| Acceso al panel con la cuenta de prueba y selección del nodo ficticio | [Figura 12](../imagenes/capturas_plataforma_web/fig12_panel_con_nodo_ficticio.png) |
| Alerta que se generó con una lectura ficticia | [Figura 13](../imagenes/capturas_plataforma_web/fig13_alerta_activa.png) |
| Estado de la interfaz después del reconocimiento | [Figura 14](../imagenes/capturas_plataforma_web/fig14_reconocimiento_de_alerta.png) |
| Alerta resuelta y descripción de cierre visible en la interfaz | [Figura 15](../imagenes/capturas_plataforma_web/fig15_cierre_documentado.png) |
| Selección del dispositivo y registros antes de exportar | [Figura 16](../imagenes/capturas_plataforma_web/fig16_historico_exportable.png) |

## Segundo ensayo (Anexo D)

El segundo ensayo usa las reglas de la versión base y el mismo tipo de entorno emulado. Se registraron el uso del umbral del nodo, el destino de la orden crítica, el rechazo del perfil inactivo, el acceso por rol y la exportación de humedad por rango.

Una repetición añadió el control de la consulta inicial del histórico del Operador, con el permiso de lectura propio y el rechazo del acceso cruzado.

Un caso adicional comprobó la clasificación justo por debajo y en el valor crítico de Gas y Polvo estimado, y la escala incluida en el CSV.
