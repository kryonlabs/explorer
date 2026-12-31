#include "menu-es.h"
#include <zx.h>
#define i18n(name) zx_import("ziran/i18n/i18n.c", name)
static Value spanishSidebar(void) {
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
            "mountable|montable\n"
            "System Drive|Unidad del sistema\n"
            "Mounted|Montado\n"
            "Not mounted|Sin montar\n"
            "Volume|Volumen\n"
            "Unknown|Desconocido\n"
            "used|usados\n"
            "free|libres\n"
            "other item|elemento\n"
            "other items|elementos\n"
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
            "Collapse|Contraer\n"
            "Display name|Nombre para mostrar\n"
            "File type|Tipo de archivo\n"
            "Size|Tamaño\n"
            "Size in bytes|Tamaño en bytes\n"
            "Last modified|Última modificación\n"
            "Hidden items|Elementos ocultos\n"
            "Free space|Espacio libre\n"
            "%s free|Espacio libre: %s\n"
            ".|,\n"
            "Folder path|Ruta de la carpeta\n"
            "Image dimensions|Dimensiones de la imagen\n"
            "Folder|carpeta\n"
            "Text document|documento de texto sin formato\n"
            "PDF document|documento PDF\n"
            "Image|imagen\n"
            "Archive|archivo comprimido\n"
            "Video|vídeo\n"
            "Audio|audio\n"
            "Special|especial\n"
            "Symbolic link|enlace simbólico\n"
            "folder|carpeta\n"
            "folders|carpetas\n"
            "file|archivo\n"
            "files|archivos\n"
            "hidden|ocultos\n"
            "hidden item|oculto\n"
            "Selection|Selección\n"
            "in search results|en los resultados de búsqueda\n"
            "in Recent|en Recientes\n"
            "Searching…|Buscando…\n");
}
static Value spanish(void) {
  static Value catalog;
  if (!zx_truth(catalog))
    catalog = zx_join(spanishSidebar(), spanishMenus());
  return catalog;
}
Value spanishLocale(void) {
  static Value result;
  static int initialized;
  if (!initialized) {
    initialized = 1;
    Value locale = zx_call(i18n("zx_i18n_system_language"));
    result = zx_bool(zxv_equal(locale, zx("es")) ||
                     zx_truth(zx_method(locale, "startsWith", "es-")));
  }
  return result;
}
Value sidebarLabel(Value key) {
  static Value lookup;
  if (!zx_truth(spanishLocale()))
    return key;
  if (!zx_truth(lookup))
    lookup = zx_call(i18n("zx_i18n_create"), spanish);
  return zx_call(lookup, 0, key);
}
