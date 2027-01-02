import { DisableDextinityGuards } from "@dextinity/cms-api";
import {
    applyDecorators,
    type CanActivate,
    Controller,
    createParamDecorator,
    type ExecutionContext,
    Injectable,
    NotFoundException,
    SetMetadata,
    UnauthorizedException,
    UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";

import { getClientInfo } from "./credentials";
import type { JellyfinSession } from "./entities/jellyfin-session.entity";
import { fromJellyfinId } from "./ids";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { JellyfinIdentityService } from "./jellyfin-identity.service";
import { getQueryValue } from "./query";

interface JellyfinRequest extends Request {
    jellyfinSession?: JellyfinSession;
}

const ACCESS = "jellyfin-access";
type Access = "public" | "imageTag";

/** Everything needs a token, except for routes with `PublicRoute` or `ImageRoute`. */
@Injectable()
export class JellyfinGuard implements CanActivate {
    constructor(
        private readonly authService: JellyfinAuthService,
        private readonly identityService: JellyfinIdentityService,
        private readonly reflector: Reflector,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        if (!(await this.authService.isEnabled())) {
            throw new NotFoundException();
        }
        const access = this.reflector.get<Access | undefined>(ACCESS, context.getHandler());
        if (access === "public") {
            return true;
        }

        const request = context.switchToHttp().getRequest<JellyfinRequest>();
        const tag = getQueryValue(request.query, "tag");
        if (access === "imageTag" && tag && this.identityService.isImageTagValid(String(request.params.itemId), tag)) {
            return true;
        }

        const { token } = getClientInfo(request);
        const session = token ? await this.authService.findSession(token) : null;
        if (!session) {
            throw new UnauthorizedException();
        }
        request.jellyfinSession = session;

        // There is only one user
        const userId = request.params.userId ?? getQueryValue(request.query, "userId");
        if (userId && fromJellyfinId(String(userId)) !== fromJellyfinId(this.identityService.userId)) {
            throw new NotFoundException();
        }
        return true;
    }
}

/** For what clients need before they sign in. */
export const PublicRoute = () => SetMetadata(ACCESS, "public" satisfies Access);

/** The tag of the image in the URL is enough. */
export const ImageRoute = () => SetMetadata(ACCESS, "imageTag" satisfies Access);

export const CurrentSession = createParamDecorator(
    (_data: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<JellyfinRequest>().jellyfinSession,
);

/** Has its own login instead of the one of Dextinity. */
export function JellyfinController() {
    return applyDecorators(Controller("jellyfin"), DisableDextinityGuards(), UseGuards(JellyfinGuard));
}
