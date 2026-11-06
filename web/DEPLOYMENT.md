# Frontend deployment

The Next.js frontend runs on the `echosystem-frontend` Oracle Cloud VM.
Caddy serves https://echosystem.social over HTTPS and redirects
https://www.echosystem.social to the apex domain, preserving the path.
The frontend calls https://api.echosystem.social.

## Deploy a change

1. Open a PR against `master` and wait for CI to pass.
2. Merge the PR. The CD workflow reruns CI, then publishes the frontend
   image to `ghcr.io/agus-marmor/echosystem-web` with the commit SHA as its tag.
3. In GitHub Actions, confirm **Deploy production frontend** succeeds.
4. Open the homepage and `/login` over HTTPS.

The production image uses Next.js standalone output. The build embeds
`NEXT_PUBLIC_API_URL=https://api.echosystem.social` in the browser bundle.
Changing that URL requires a new image build.

CD uses the `production-frontend` GitHub Actions environment. Its secrets
are `WEB_DEPLOY_HOST`, `WEB_DEPLOY_USER`, `WEB_DEPLOY_SSH_KEY`, and
`WEB_DEPLOY_KNOWN_HOSTS`. The workflow authenticates to GHCR with its
GitHub Actions token and verifies the SSH host key before connecting.

## Inspect a deployment

Connect to the frontend VM over SSH and run:

```bash
sudo docker inspect --format '{{.Config.Image}}' echosystem-web
sudo docker logs --tail 80 echosystem-web
sudo docker logs --tail 80 echosystem-caddy
```
