/**
 * Marks a dropdown or menu that is portalled to the body but belongs to whatever opened it.
 * A sheet keeps the focus inside itself, and treats the focus being in one of these as still
 * inside: otherwise opening a Select in a sheet would look like the focus escaping it.
 */
export const FLOATING_LAYER_ATTRIBUTE = "data-floating-layer";

export function isInFloatingLayer(node: Node | null): boolean {
  const element = node instanceof Element ? node : node?.parentElement ?? null;
  return !!element?.closest(`[${FLOATING_LAYER_ATTRIBUTE}]`);
}
