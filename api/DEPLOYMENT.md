# Production API

## Infrastructure

| Component | Service |
|---|---|
| API | Oracle Cloud VM running Docker |
| Database | MongoDB Atlas |
| HTTPS | Caddy |
| Authentication emails | Resend |

API URL: https://api.echosystem.social

The frontend deployment is tracked separately in #17.
Full deployed authentication verification is tracked in #18.

## Server access

Each developer uses their own SSH key and Linux account.
Ask the deployment maintainer to add your public key.

```bash
ssh -i <PRIVATE_KEY_PATH> <USERNAME>@<SERVER_IP>
```

Never share private keys. Deployment commands require authorized
sudo access.

## Configuration

Production environment variables are stored in:

```text
/home/ubuntu/echosystem/api.env
```

Required variables:

- NODE_ENV=production
- PORT=5000
- MONGODB_URI
- BETTER_AUTH_SECRET
- BETTER_AUTH_URL=https://api.echosystem.social
- WEB_ORIGIN=https://echosystem.social
- RESEND_API_KEY
- MAIL_FROM=EchoSystem <noreply@mail.echosystem.social>

Google login uses GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
Its production callback is:

https://api.echosystem.social/api/auth/callback/google

Keep credentials outside Git and Docker images.
Recreate the API container after changing environment variables.

## Deploy an update

From the repository root on your development machine:

```bash
docker build -f api/Dockerfile -t echosystem-api:prod ./api
docker save -o echosystem-api-prod.tar echosystem-api:prod
```

Transfer the archive to the VM using scp. Keep it outside Git.
The current VM requires a linux/amd64 image.

On the VM, preserve the running image before loading the replacement:

```bash
sudo docker tag \
  "$(sudo docker inspect --format '{{.Image}}' echosystem-api)" \
  echosystem-api:rollback

sudo docker load -i <PATH_TO_IMAGE_ARCHIVE>
```

Replace the API container:

```bash
sudo docker stop echosystem-api
sudo docker rm echosystem-api

sudo docker run -d \
  --name echosystem-api \
  --restart unless-stopped \
  --env-file /home/ubuntu/echosystem/api.env \
  -p 127.0.0.1:5000:5000 \
  echosystem-api:prod
```

This causes brief downtime. Coordinate deployments with the other
API developer.

## Verify and troubleshoot

```bash
curl -fsS https://api.echosystem.social/health
curl -fsS https://api.echosystem.social/api/auth/ok
curl -i https://api.echosystem.social/api/me
```

Expected results:

- /health: status ok and database connected
- /api/auth/ok: ok true
- /api/me without authentication: HTTP 401

View logs:

```bash
sudo docker logs --tail 100 echosystem-api
sudo docker logs --tail 100 echosystem-caddy
```

Caddy proxies HTTPS requests to 127.0.0.1:5000.
Its configuration is /home/ubuntu/echosystem/caddy/Caddyfile.
Preserve its certificate volumes when replacing the Caddy container.

## Rollback

Stop and remove the failed API container, then repeat the start command
using echosystem-api:rollback instead of echosystem-api:prod.

Rolling back the image does not revert environment or database changes.

## Database

The API uses a database account restricted to readWrite on echosystem.
Atlas allows connections from the VM's public IP.

Coordinate validator and index changes before applying them.
Never run demo seeds against production.

Database backups and a tested restore procedure remain outstanding.