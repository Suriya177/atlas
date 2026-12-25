import { useState } from "react";
import { api, ApiError, type Profile as ProfileData } from "../api";
import { signOut } from "../auth";
import { RequireSignIn, Status, useLoad } from "../hooks";

/** The first visit after sign-up creates the profile. */
async function loadProfile(): Promise<ProfileData> {
  try {
    return await api<ProfileData>("/v1/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return api<ProfileData>("/v1/me", { method: "PUT", body: {} });
    }
    throw error;
  }
}

function ProfileForm() {
  const { data, error, setData } = useLoad(loadProfile, []);
  const [failure, setFailure] = useState<Error>();

  const update = (body: Partial<ProfileData>) => {
    setFailure(undefined);
    api<ProfileData>("/v1/me", { method: "PUT", body }).then(setData, setFailure);
  };

  async function remove() {
    if (!window.confirm("Delete your account? This cannot be undone.")) return;
    try {
      await api("/v1/me", { method: "DELETE" });
      await signOut();
    } catch (e) {
      setFailure(e as Error);
    }
  }

  if (!data) return <Status error={error} loading />;
  return (
    <section className="card form">
      <h1>Profile</h1>
      <dl>
        <dt>Email</dt><dd>{data.email ?? "Not verified"}</dd>
        <dt>Phone</dt><dd>{data.phone ?? "No verified number"}</dd>
      </dl>
      <h2>Notifications</h2>
      <label className="check">
        <input type="checkbox" checked={data.emailEnabled} onChange={(e) => update({ emailEnabled: e.target.checked })} />
        Email me about my orders
      </label>
      <label className="check">
        <input type="checkbox" checked={data.smsEnabled} disabled={!data.phone}
          onChange={(e) => update({ smsEnabled: e.target.checked })} />
        Send text messages too (needs a verified phone number)
      </label>
      <Status error={failure} />
      <div className="row">
        <button className="secondary" onClick={() => void signOut()}>Sign out</button>
        <button className="danger" onClick={() => void remove()}>Delete account</button>
      </div>
    </section>
  );
}

export const Profile = () => <RequireSignIn><ProfileForm /></RequireSignIn>;
