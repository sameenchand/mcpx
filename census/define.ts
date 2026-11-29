// The CLI build injects __VERSION__; define it here so the library runs unbundled.
(globalThis as Record<string, unknown>).__VERSION__ = "census";
