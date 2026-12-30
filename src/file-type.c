#include <zx.h>

Value extension(Value name) {
  for (int i = zx_length(name) - 1; i > 0; --i)
    if (zx_equal(zx_method(name, "charAt", i), "."))
      return zx_method(zx_method(name, "slice", i), "toLowerCase");
  return zx("");
}

/* Space delimiters require a complete suffix match. */
static int member(Value suffix, Value extensions) {
  return zx_number(
             zx_method(extensions, "indexOf", zx_join(" ", suffix, " "))) >= 0;
}

Value entryType(Value entry) {
  Value kind = zx_get(entry, "kind");
  if (zx_equal(kind, "dir"))
    return zx("Folder");
  if (zx_equal(kind, "other"))
    return zx_truth(zx_get(entry, "link")) ? zx("Symbolic link")
                                           : zx("Special");
  Value ext = extension(zx_get(entry, "name"));
  if (!zx_length(ext))
    return zx("File");
  if (member(ext,
             zx(" .png .jpg .jpeg .gif .webp .bmp .svg .tiff .avif .ico ")))
    return zx("Image");
  if (member(ext, zx(" .mp3 .ogg .wav .flac .opus .m4a ")))
    return zx("Audio");
  if (member(ext, zx(" .mp4 .mkv .webm .avi .mov ")))
    return zx("Video");
  if (member(ext, zx(" .zip .tar .gz .xz .bz2 .7z .rar ")))
    return zx("Archive");
  if (zx_equal(ext, ".pdf"))
    return zx("PDF document");
  if (member(ext, zx(" .txt .md .log .json .ts .tsx .js .jsx .c .h .css .html "
                     ".xml .yaml .yml .toml .ini .conf .sh .lua .py .rs .go "
                     ".java .sql .csv ")))
    return zx("Text document");
  return zx_join(zx_method(ext, "slice", 1), " file");
}

Value isTextEntry(Value entry) {
  return zx_bool(zx_equal(entryType(entry), "Text document"));
}
