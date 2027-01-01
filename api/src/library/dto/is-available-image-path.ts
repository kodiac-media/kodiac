import { Matches } from "class-validator";

/** The path is part of a URL that is loaded, so it must not lead to another path. Uploaded images have hyphens, unlike those of TMDB. */
export const IsAvailableImagePath = () => Matches(/^\/\w+\.\w+$/);
