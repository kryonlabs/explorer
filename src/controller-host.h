#define provide(module, key) set(provider, key, zx_import(module, key))
