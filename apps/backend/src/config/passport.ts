import passport from "passport";
import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import { env } from "./env.js";
import { RevokedToken } from "../models/RevokedToken.js";

interface JwtPayload {
  sub?: string;
  jti?: string;
  fid?: string;
}

/**
 * Configures Passport's JWT strategy. Extracts the token from the
 * Authorization header ("Bearer <token>"), verifies its signature against
 * JWT_SECRET, checks the jti denylist for server-side revocation, and passes
 * the decoded user to downstream middleware via req.user.
 *
 * Deliberately does NOT check on-chain identity status here — that's a
 * separate concern handled by requireActiveIdentity middleware, since not
 * every authenticated route needs an active identity (e.g. checking your
 * own pending registration status).
 */
passport.use(
  new JwtStrategy(
    {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: env.JWT_SECRET,
    },
    async (payload: JwtPayload, done) => {
      try {
        if (!payload?.sub || !payload?.jti) {
          return done(null, false);
        }

        const isRevoked = await RevokedToken.exists({ jti: payload.jti });
        if (isRevoked) {
          return done(null, false);
        }

        return done(null, {
          address: payload.sub,
          jti: payload.jti,
          fid: payload.fid,
        });
      } catch (error) {
        return done(error, false);
      }
    }
  )
);

export default passport;
