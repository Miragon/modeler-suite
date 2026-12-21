/** What a call on a destroyed modeler rejects with, in every Miragon renderer the same words. */
export function destroyedError(): Error {
  return new Error("The modeler was destroyed.");
}
