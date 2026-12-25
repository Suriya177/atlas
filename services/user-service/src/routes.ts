import { ApiError, parse, uuidv7, type Authenticate, type Pool } from "@atlas/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { IdentityProvider } from "./identity.js";

interface ProfileRow {
  id: string;
  email: string | null;
  phone: string | null;
  email_enabled: boolean;
  sms_enabled: boolean;
  deleted_at: Date | null;
}

const preferences = z.strictObject({
  emailEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
});

const view = (row: ProfileRow) => ({
  id: row.id,
  email: row.email,
  phone: row.phone,
  emailEnabled: row.email_enabled,
  smsEnabled: row.sms_enabled,
});

export function publicRoutes(app: FastifyInstance, pool: Pool, authenticate: Authenticate, identity: IdentityProvider) {
  const find = async (sub: string): Promise<ProfileRow | undefined> =>
    (await pool.query<ProfileRow>("SELECT * FROM users.profile WHERE cognito_sub = $1", [sub])).rows[0];

  const current = async (request: FastifyRequest) => {
    const user = await authenticate(request);
    const profile = await find(user.sub);
    if (profile?.deleted_at) throw new ApiError(410, "account_deleted", "This account has been deleted");
    return { user, profile };
  };

  app.get("/v1/me", async (request) => {
    const { profile } = await current(request);
    if (!profile) throw new ApiError(404, "profile_not_found", "No profile yet; create it with PUT /v1/me");
    return view(profile);
  });

  app.put("/v1/me", async (request, reply) => {
    const { user, profile } = await current(request);
    const body = parse(preferences, request.body ?? {});

    // Ask the identity provider on first sign-in, and again before enabling SMS.
    const contact = !profile || body.smsEnabled ? await identity.getContact(user.username) : undefined;
    const phone = contact ? contact.phone : (profile?.phone ?? null);
    if (body.smsEnabled && !phone) {
      throw new ApiError(422, "phone_not_verified", "Text messages need a verified phone number");
    }

    const { rows } = await pool.query<ProfileRow>(
      `INSERT INTO users.profile (id, cognito_sub, email, phone, email_enabled, sms_enabled)
       VALUES ($1, $2, $3, $4, COALESCE($5, true), COALESCE($6, false))
       ON CONFLICT (cognito_sub) DO UPDATE SET
         email = COALESCE($3, users.profile.email),
         phone = COALESCE($4, users.profile.phone),
         email_enabled = COALESCE($5, users.profile.email_enabled),
         sms_enabled = COALESCE($6, users.profile.sms_enabled),
         updated_at = now()
       RETURNING *`,
      [uuidv7(), user.sub, contact?.email ?? null, phone, body.emailEnabled ?? null, body.smsEnabled ?? null],
    );
    return reply.code(profile ? 200 : 201).send(view(rows[0]!));
  });

  app.delete("/v1/me", async (request, reply) => {
    const user = await authenticate(request);
    // Erase first; the row stays as a tombstone. Both steps are safe to repeat.
    await pool.query(
      `INSERT INTO users.profile (id, cognito_sub, deleted_at) VALUES ($1, $2, now())
       ON CONFLICT (cognito_sub) DO UPDATE SET email = NULL, phone = NULL,
         email_enabled = false, sms_enabled = false, deleted_at = now(), updated_at = now()`,
      [uuidv7(), user.sub],
    );
    await identity.deleteUser(user.username);
    return reply.code(204).send();
  });
}

/** Port 8081 only. The ID is the user ID carried in orders: the token's `sub`. */
export function internalRoutes(app: FastifyInstance, pool: Pool, authorize: (r: FastifyRequest) => Promise<void>) {
  app.get("/internal/users/:id/contact", async (request) => {
    await authorize(request);
    const { id } = parse(z.object({ id: z.uuid() }), request.params);
    const { rows } = await pool.query<ProfileRow>(
      "SELECT * FROM users.profile WHERE cognito_sub = $1 AND deleted_at IS NULL",
      [id],
    );
    if (!rows[0]) throw new ApiError(404, "not_found", "No such user");
    const { email, phone, emailEnabled, smsEnabled } = view(rows[0]);
    return { email, phone, emailEnabled, smsEnabled };
  });
}
