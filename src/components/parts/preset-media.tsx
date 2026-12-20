/* eslint-disable @next/next/no-img-element -- freeform's pictures are plain lazy images today; moving them to
   `ResponsiveImage` changes the page's bytes, so it waits for a site that opts in (DESIGN-PHASES-2-5 §5.3). */
import type { ReactNode } from "react";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import type { PlainPicture, PresetPicture, Recipe } from "@/lib/parts/recipes";
import type { ImagePart, VideoPart } from "@/lib/parts/schema";
import { textOf, type RenderContext } from "./context";
import { motionProps, partMotion } from "./part-motion";

/*
 * The pictures and videos of wave D's presets (plan 42 phase 3), drawn exactly as their old sections drew them: the
 * hero's photos from the URL and size it was handed, freeform's plain lazy pictures and plain videos.
 */

/**
 * A hero photo: `ResponsiveImage` with the URL, size and loading priority the section decided. It is an image of the site's
 * image kind (4.3); only a lazy one takes the kind's `follow`, as the level's photo fade does, so a hero photo loaded at once never fades.
 */
export function presetPicture(part: ImagePart, recipe: Recipe, picture: PresetPicture, context: RenderContext): ReactNode {
  const path = typeof part.props.src === "string" && part.props.src ? part.props.src : null;
  const motion = partMotion(part, context.data, { kind: "image", hosted: context.host !== undefined, hostMoves: context.host?.moves, lazy: !(picture.priority || picture.eager) });
  const image = (
    <ResponsiveImage
      key={part.id}
      src={path}
      url={picture.url}
      alt={textOf(part.props.alt)}
      width={picture.width}
      height={picture.height}
      fill={picture.fill}
      priority={picture.priority}
      eager={picture.eager}
      objectPosition={picture.objectPosition}
      sizes={recipe.sizes}
      className={recipe.className || undefined}
    />
  );
  return withImageMotion(image, motion.output);
}

/**
 * A freeform picture: a plain `<img>`, lazy, decoded off the main thread, with its own size when known so its box is
 * reserved before it arrives (audit E-11).
 */
export function plainPicture(part: ImagePart, recipe: Recipe, picture: PlainPicture, context: RenderContext): ReactNode {
  const motion = partMotion(part, context.data, { kind: "image", hosted: context.host !== undefined, hostMoves: context.host?.moves });
  return (
    <img
      key={part.id}
      src={picture.url}
      alt={textOf(part.props.alt)}
      loading="lazy"
      decoding="async"
      width={picture.width}
      height={picture.height}
      className={recipe.className}
      {...motionProps(motion.output)}
    />
  );
}

/** A freeform video file: a plain `<video controls>` of the site's own file. */
export function plainVideo(part: VideoPart, recipe: Recipe, url: string): ReactNode {
  return <video key={part.id} controls src={url} className={recipe.className} />;
}
