import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { completeSignIn } from "../auth";
import { Status } from "../hooks";

export function AuthCallback() {
  const navigate = useNavigate();
  const [error, setError] = useState<Error>();
  const started = useRef(false);

  useEffect(() => {
    // A code can be exchanged only once, and React may run effects twice.
    if (started.current) return;
    started.current = true;
    completeSignIn(window.location.search)
      .then(async (returnTo) => {
        // Orders can be emailed only if the profile exists.
        await api("/v1/me").catch(() => api("/v1/me", { method: "PUT", body: {} })).catch(() => {});
        navigate(returnTo, { replace: true });
      })
      .catch(setError);
  }, [navigate]);

  return <Status error={error} loading />;
}
