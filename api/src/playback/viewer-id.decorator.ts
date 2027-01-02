import { createParamDecorator } from "@nestjs/common";

/** Also used by the apps of other servers, which have no account in Kodiac. */
export const DEFAULT_VIEWER_ID = "default";

/**
 * ID of the user who watches. Clients cannot choose it.
 *
 * The site has no login yet, so everybody is the same user. With the login, only this function has to change: it then
 * returns the ID of the user from the request.
 */
export const ViewerId = createParamDecorator((): string => DEFAULT_VIEWER_ID);
