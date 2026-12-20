import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from "react";
import type { MotionOutput } from "@/lib/animation/resolve";
import { ResponsiveImage, type ResponsiveImageProps } from "./responsive-image";

/*
 * The animation setting's attributes on a picture's `<img>` (RS-ANIM-02, design 9.2). `ResponsiveImage` is drawn inside
 * `<picture style="display: contents">`, which has no box to move, so the `data-ra-*` attributes and `--ra-*` properties belong on
 * the `<img>` itself. `ResponsiveImage` is also bundled into client chunks (the photo viewer and the carousels import it), so it is
 * left untouched: this server-only helper draws it and then puts the attributes on the `<img>` it returned. Nothing changes for an
 * image that sets none (the element comes back as it is), so a site without animation keeps its bytes, client JavaScript included.
 */

/** `node`'s `<img>` (or the `<img>` inside its `<picture>`) with the attributes and properties added; any other node as it is. */
function withAttributes(node: ReactNode, motion: MotionOutput): ReactNode {
  if (!isValidElement<{ style?: CSSProperties; children?: ReactNode }>(node)) return node;
  if (node.type === "img") {
    const style = Object.keys(motion.style).length === 0 ? {} : { style: { ...node.props.style, ...(motion.style as CSSProperties) } };
    return cloneElement(node, { ...motion.attributes, ...style });
  }
  if (node.type === "picture") return cloneElement(node, undefined, Children.map(node.props.children, (child) => withAttributes(child, motion)));
  return node;
}

/**
 * A `ResponsiveImage` element, with `motion` written on the `<img>` it draws. Without `motion` the element is returned untouched.
 * `ResponsiveImage` is a plain function with no hook, so calling it here draws exactly what the element would.
 */
export function withImageMotion(image: ReactElement<ResponsiveImageProps>, motion: MotionOutput | null): ReactNode {
  if (!motion) return image;
  const drawn = withAttributes(ResponsiveImage(image.props), motion);
  return isValidElement(drawn) && image.key !== null ? cloneElement(drawn, { key: image.key }) : drawn;
}
