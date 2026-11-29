# MineSafe — Portal de documentación

1. Descomprime el ZIP. Si Pages publica desde main / (root), sube la carpeta documentacion a la raíz. Si publica desde main /docs, súbela dentro de docs. Si utiliza GitHub Actions, incorpora la carpeta al artefacto publicado mediante el flujo existente.
2. No reemplaces index.html ni cambies la configuración de publicación existente sin revisarla.
3. Agrega los PDF y BPMN reales en las carpetas correspondientes. Edita catalogo.js: ajusta archivo al nombre exacto y cambia disponible: false a true únicamente cuando exista el archivo.
4. Confirma el despliegue y abre https://whitewolf260501-hash.github.io/-MineSafe_Web_Hibrida/documentacion/ antes de generar el QR. La URL supone el dominio predeterminado de Pages.
5. No publiques credenciales, datos personales ni evidencias internas sensibles. El portal es público y no implementa autenticación.

El paquete contiene una plantilla funcional, no manuales oficiales ni diagramas validados. Puedes abrir index.html localmente para probar el buscador.
