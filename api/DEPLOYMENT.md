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

### Hosting configuration and limits

- Oracle: VM.Standard.E2.1.Micro in Ashburn, AD-2.
- OS: Ubuntu 24.04 Minimal, AMD64.
- Resources: 1 GB RAM, 1/8 OCPU baseline with bursting,
  approximately 47 GB boot storage, and 2 GB swap.
- Database: MongoDB Atlas Free cluster, hosted separately.

Oracle compute and boot storage are covered by Always Free while
the account remains within its allowances. The tenancy includes
200 GB total Always Free boot/block storage in its home region.
Idle compute instances may be reclaimed.

Atlas uses the Free tier; its resource and connection limits apply.
Domain registration is a separate recurring expense.
Review provider usage and billing before enabling paid resources.

Provider references:
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/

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


## Automatic deployment

After a push to master passes all CI checks, GitHub Actions builds
the production API image and publishes it to GitHub Container Registry,
tagged with the commit SHA.

The deployment job uses the production GitHub environment and a
dedicated SSH key to connect to Oracle. Production application secrets
remain in /home/ubuntu/echosystem/api.env.

scripts/deploy-api.sh replaces the API container, checks local health
and public HTTPS endpoints, and restores the previous container if
deployment verification fails.

Deployments cause brief downtime and run one at a time.
Database validators, indexes, and migrations remain explicit steps.

Inspect deployment results in the GitHub Actions workflow logs.
The manual deployment and rollback instructions below remain available
for recovery.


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

### Manual backup

Backups are currently manual. Run on the Oracle VM, choosing a unique
filename for each backup replace YYYYMMDD with the current date:

```bash
mkdir -p ~/echosystem/backups
chmod 700 ~/echosystem/backups

sudo docker run --rm \
  --env-file "$HOME/echosystem/api.env" \
  -v "$HOME/echosystem/backups:/backups" \
  mongo:8.0 \
  sh -c 'exec mongodump --uri="$MONGODB_URI" --db=echosystem --archive=/backups/echosystem-YYYYMMDD.archive.gz --gzip'

sudo chown ubuntu:ubuntu ~/echosystem/backups/echosystem-YYYYMMDD.archive.gz
chmod 600 ~/echosystem/backups/echosystem-YYYYMMDD.archive.gz
```

Copy the archive off the VM. From Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\EchoSystemBackups"

scp -i "<PRIVATE_KEY_PATH>" `
  ubuntu@<SERVER_IP>:~/echosystem/backups/echosystem-YYYYMMDD.archive.gz `
  "$HOME\EchoSystemBackups\"
```

Archives contain sensitive data. Keep them outside Git and restrict
access to their storage location.

This dump does not provide a guaranteed point-in-time snapshot while
writes are occurring. Coordinate a maintenance window when consistency
across collections is required.

### Restore verification

Restore into a temporary local container, never directly over production :

```powershell
docker run -d --name echosystem-restore-check mongo:8.0

docker cp "$HOME\EchoSystemBackups\echosystem-YYYYMMDD.archive.gz" echosystem-restore-check:/tmp/backup.archive.gz
```

Wait for MongoDB to become ready, then run:

```powershell
docker exec echosystem-restore-check mongorestore --archive=/tmp/backup.archive.gz --gzip

docker exec echosystem-restore-check mongosh echosystem --quiet --eval 'db.getCollectionInfos()'
docker exec echosystem-restore-check mongosh echosystem --quiet --eval 'db.profiles.getIndexes()'
docker exec echosystem-restore-check mongosh echosystem --quiet --eval 'db.friendships.getIndexes()'
```

Inspect restored records and compare collection counts with the backup
output. Remove the temporary container after verification:

```powershell
docker rm -f -v echosystem-restore-check
```

The initial production backup was restored successfully with both
collections, validators, and indexes intact. Both collections were empty,
so document recovery has not yet been verified.

Scheduled backups, retention rules, and recovery testing with populated
data remain follow-up work.

## Deployment verification

- API health and authentication health endpoints respond over HTTPS.
- Unauthenticated /api/me returns HTTP 401.
- A temporary Atlas record survived API container recreation and was removed.
- Git history scan: 52 commits scanned; no secrets detected.
- Production image secret scan: no findings.
- Production profiles and friendships contained no demo data.
- Manual backup restored collection validators and indexes successfully.

The initial backup contained no documents. Recovery of populated data
and scheduled backups remain follow-up work.
Secret scans reduce risk but do not guarantee that every secret is absent.

## Deployment credential rotation

1. Generate a new dedicated deployment SSH key.
2. Add its public key to the VM's authorized_keys, keeping the old key.
3. Verify the new key connects and can run sudo -n docker.
4. Replace DEPLOY_SSH_KEY in the production GitHub environment.
5. Verify a successful deployment using the new key.
6. Remove the old public key from authorized_keys.

If the VM's SSH host key changes, verify the replacement through a
trusted VM console before updating DEPLOY_KNOWN_HOSTS.

Application credentials are rotated in api.env on the VM.
Recreate the API container afterward and verify API health.