/** Workflows that happen around the live traffic. Facts come from docs/. */
export const guides: { id: string; name: string; summary: string; steps: [string, string][] }[] = [
  {
    id: "security", name: "Security checks", summary: "What a request must pass before it touches data",
    steps: [
      ["Request arrives", "Connections need TLS 1.2 or later."],
      ["Too many?", "An address is blocked above 2,000 requests in 5 minutes, or 100 new orders."],
      ["Valid token?", "The service checks the signature, issuer, app and expiry."],
      ["Allowed to see it?", "The user ID comes from the token, never from the request. Other people's orders look as if they don't exist."],
      ["Sign in to the database", "Each service has its own database role and no stored password."],
      ["Read or save", "Data is encrypted when stored and when sent to the database."],
      ["Refuse", "The request ends here and no data is read."],
    ],
  },
  {
    id: "release", name: "Release new code", summary: "From a merge to running pods",
    steps: [
      ["Merge a change", "An engineer's change is reviewed and merged."],
      ["Test and scan", "The pipeline checks the code, dependencies, secrets and infrastructure."],
      ["Build one image", "The image is built once and used everywhere."],
      ["Record the version", "The exact image is written to Git. GitLab has no access to the cluster."],
      ["Argo CD notices", "Argo CD reads the change and starts the update."],
      ["Update the database", "The change must also work with the old version, because both run for a while."],
      ["Pods healthy?", "Old pods stop only when new ones report ready."],
      ["Promote", "The same image moves on through a reviewed merge request."],
      ["Roll back", "The rollout stops, and reverting the change restores the last version."],
    ],
  },
  {
    id: "build", name: "Build the platform", summary: "Creating the infrastructure with Terraform",
    steps: [
      ["Prepare the account", "Create the admin roles and request more Elastic IP addresses."],
      ["Create state storage", "A protected bucket keeps Terraform's record of what exists."],
      ["Shared resources", "All environments share these in one AWS account."],
      ["Network", "Each environment gets its own private network."],
      ["EKS cluster", "The Kubernetes API is private and secrets are encrypted."],
      ["Data and messaging", "These sit in private subnets with no internet route."],
      ["Install Argo CD", "An engineer connects through the runner host, because the cluster has no public address."],
      ["Services start", "Argo CD installs everything else from Git, once the database users exist."],
    ],
  },
  {
    id: "monitor", name: "Watch and alert", summary: "How a problem reaches an engineer",
    steps: [
      ["Services report", "Every service publishes measurements and writes structured logs."],
      ["Collect metrics", "Prometheus keeps 15 days of measurements."],
      ["Rule broken?", "Rules cover errors, slow orders, stuck orders and delayed events."],
      ["Send the alert", "All alerts go to one topic, which the on-call tool should subscribe to."],
      ["Follow the runbook", "Each urgent alert links to written steps."],
      ["Store logs", "Fluent Bit ships the logs. They never contain tokens or contact details."],
      ["Watch AWS itself", "These still work when the cluster is down."],
    ],
  },
  {
    id: "recover", name: "Recover data", summary: "Getting the database back",
    steps: [
      ["Back up all the time", "Aurora can be restored to a moment in the past, up to about 5 minutes ago."],
      ["Copy to a second region", "Up to 24 hours of data could be lost if the main region is destroyed."],
      ["What was lost?", "A bad change and a lost region need different answers."],
      ["Restore a copy", "Restore to a new database beside the damaged one, then switch."],
      ["Rebuild elsewhere", "The data copy exists, but the Terraform for a second region hasn't been written."],
      ["Check and reopen", "Check orders and stock before customers return."],
    ],
  },
];
