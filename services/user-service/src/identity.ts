import {
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
} from "@aws-sdk/client-cognito-identity-provider";
import { oneOf, required } from "@atlas/shared";

/** Contact details come only from the identity provider, and only when verified. */
export interface Contact {
  email: string | null;
  phone: string | null;
}

export interface IdentityProvider {
  getContact(username: string): Promise<Contact>;
  deleteUser(username: string): Promise<void>;
}

function cognito(): IdentityProvider {
  const client = new CognitoIdentityProviderClient({ requestHandler: { requestTimeout: 2000 }, maxAttempts: 2 });
  const UserPoolId = required("COGNITO_USER_POOL_ID");
  return {
    async getContact(Username) {
      const user = await client.send(new AdminGetUserCommand({ UserPoolId, Username }));
      const attributes = new Map(user.UserAttributes?.map((a) => [a.Name, a.Value]));
      const verified = (name: string) =>
        attributes.get(`${name}_verified`) === "true" ? (attributes.get(name) ?? null) : null;
      return { email: verified("email"), phone: verified("phone_number") };
    },
    async deleteUser(Username) {
      try {
        await client.send(new AdminDeleteUserCommand({ UserPoolId, Username }));
      } catch (error) {
        if (!(error instanceof UserNotFoundException)) throw error;
      }
    },
  };
}

/** Stand-in used locally: the token issuer's admin endpoints. */
function local(): IdentityProvider {
  const base = required("LOCAL_IDENTITY_URL");
  const call = async (username: string, method: string) => {
    const response = await fetch(`${base}/admin/users/${encodeURIComponent(username)}`, {
      method,
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) throw new Error(`identity provider returned ${response.status}`);
    return response;
  };
  return {
    getContact: async (username) => (await call(username, "GET")).json() as Promise<Contact>,
    deleteUser: async (username) => void (await call(username, "DELETE")),
  };
}

export function createIdentityProvider(): IdentityProvider {
  return oneOf("IDENTITY_PROVIDER", ["cognito", "local"], "cognito") === "cognito" ? cognito() : local();
}
