# Security

This repository is a public portfolio and a self-contained mock demo. It contains no credentials, no
connection to INFINORA's private systems, and the demo makes no network requests.

If you find something that looks like a secret, personal data or private company information in this
repository, or a security problem in the demo, please contact INFINORA on X at
[@infinoraAI](https://x.com/infinoraAI) by direct message rather than opening a public issue.

Every change is checked in CI by `scripts/scan-public.mjs` (secrets, internal identifiers, private paths,
image metadata, links) over the files and the full git history. Before publication the repository is
also scanned with the open-source secret scanner gitleaks.
