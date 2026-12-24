let supported: boolean | null = null;

/** three.js needs WebGL 2. The answer is kept, because every probe costs a graphics context. */
export function isWebGLSupported(): boolean {
  if (supported === null) {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      supported = context !== null;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      supported = false;
    }
  }
  return supported;
}
