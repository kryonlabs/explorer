#include <zx.h>
#define i18n(name) zx_import("ziran/i18n/i18n.c", name)
static Value spanish(void) {
  return zx("Places|Lugares\n"
            "Computer|Equipo\n"
            "Home|Carpeta personal\n"
            "Desktop|Escritorio\n"
            "Documents|Documentos\n"
            "Downloads|Descargas\n"
            "Music|Música\n"
            "Pictures|Imágenes\n"
            "Videos|Vídeos\n"
            "Recent|Recientes\n"
            "Trash|Papelera\n"
            "Bookmarks|Marcadores\n"
            "Devices|Dispositivos\n"
            "File System|Sistema de archivos\n"
            "Network|Red\n"
            "Browse Network|Navegar por la red\n"
            "Connect to Server…|Conectar al servidor…\n"
            "Mount|Montar\n"
            "Unmount|Desmontar\n"
            "Eject|Expulsar\n"
            "Safely Remove|Extraer de forma segura\n"
            "Disconnect|Desconectar\n"
            "Stop|Detener\n"
            "Lock|Bloquear\n"
            "Open in New Tab|Abrir en una pestaña nueva\n"
            "Open in New Window|Abrir en una ventana nueva\n"
            "Copy Here|Copiar aquí\n"
            "Create Folder…|Crear carpeta…\n"
            "Properties|Propiedades\n"
            "Hide from Devices|Ocultar en Dispositivos\n"
            "Options for|Opciones de\n"
            "Right-click to choose visible devices|Haga clic derecho para "
            "elegir los dispositivos visibles\n"
            "Drop folders to bookmark them. Right-click to choose visible "
            "bookmarks|Suelte carpetas para añadirlas a los marcadores. Haga "
            "clic derecho para elegir los marcadores visibles\n"
            "Drop folders to bookmark them. Right-click to choose visible "
            "places|Suelte carpetas para añadirlas a los marcadores. Haga clic "
            "derecho para elegir los lugares visibles\n"
            "Places and folders|Lugares y carpetas\n"
            "Folders|Carpetas\n"
            "Expand|Expandir\n"
            "Collapse|Contraer\n");
}
Value sidebarLabel(Value key) {
  static int initialized, es;
  static Value lookup;
  if (!initialized) {
    Value locale = zx_call(i18n("zx_i18n_system_language"));
    es = zxv_equal(locale, zx("es")) ||
         zx_truth(zx_method(locale, "startsWith", "es-"));
    if (es)
      lookup = zx_call(i18n("zx_i18n_create"), spanish);
    initialized = 1;
  }
  return es ? zx_call(lookup, 0, key) : key;
}
