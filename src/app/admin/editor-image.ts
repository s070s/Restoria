import NextImageModule from "next/image";

// Next's bundler hands this file the component itself; Node's ESM loader (tsx tests) hands it the CommonJS module
// object, whose `.default` is the component. Both resolve to the same `next/image` component.
const moduleObject = NextImageModule as unknown as { default?: typeof NextImageModule };
export const EditorImage = moduleObject.default ?? NextImageModule;
