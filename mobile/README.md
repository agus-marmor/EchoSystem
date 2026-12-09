# EchoSystem Mobile

EchoSystem's mobile application is built with React Native, Expo and Better Auth. It shares the Express API, MongoDB database and user accounts with the web application when both clients use the same backend.

The Expo project is located in `mobile/app`. This guide covers Windows development with Android Studio, a local Android development build (including Google sign-in), Cloudflare Tunnel, and the existing Expo Go / Docker workflow.

## 1. Prerequisites

Install these tools on your computer:

- [Git](https://git-scm.com/downloads)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Linux containers enabled
- [Node.js](https://nodejs.org/) (Node 24, matching the project's Docker image) and npm
- [Android Studio](https://developer.android.com/studio) with Android SDK, SDK Platform-Tools, Android Emulator, and the SDK platform and build tools required by the Expo/Gradle build
- A compatible JDK for the Android Gradle build (JDK 17 is the usual React Native starting point; follow the build's requirements if different)
- Internet access for dependency downloads, Google sign-in and Cloudflare

Expo Go and an Expo account are optional for the local Android Studio workflow. They are needed for the Docker/Expo tunnel workflow described later.

## 2. Clone and prepare the project

Open PowerShell:

```powershell
git clone https://github.com/agus-marmor/EchoSystem.git
cd EchoSystem
```

If you already cloned it, open your existing checkout and update it:

```powershell
git switch master
git pull --ff-only origin master
```

Commit or stash any local changes before switching branches. Run Docker commands from the repository root; run Expo commands from `mobile/app`.

### Configure the API

Start Docker Desktop and wait for its engine to be ready. From the repository root:

```powershell
if (!(Test-Path api/.env)) { Copy-Item api/.env.example api/.env }
docker run --rm node:24-trixie-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
notepad api/.env
```

For a new environment, copy the generated secret into `BETTER_AUTH_SECRET`. Preserve any existing working secret and configuration.

```dotenv
BETTER_AUTH_SECRET=YOUR_GENERATED_SECRET
BETTER_AUTH_URL=http://localhost:5000
SMTP_HOST=mailpit
SMTP_PORT=1025
MAIL_FROM=EchoSystem <noreply@echosystem.test>
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Leave the Google variables empty unless you have the team's OAuth credentials or your own configured Google OAuth client. Never put secrets in mobile environment variables or commit them to Git.

See the [API README](../api/README.md) for more server configuration.

### Start the local backend and website

```powershell
docker compose stop mobile
docker compose up -d --build api web mailpit
docker compose ps
curl.exe -i http://localhost:5000/health
curl.exe -i http://localhost:5000/api/auth/ok
```

Compose starts MongoDB and initializes its replica set and database indexes automatically. Wait for the health checks to succeed before launching mobile.

| Service | Address on your computer |
| --- | --- |
| Web application | http://localhost:3000 |
| API | http://localhost:5000 |
| API health | http://localhost:5000/health |
| Authentication health | http://localhost:5000/api/auth/ok |
| Mailpit | http://localhost:8025 |
| Metro (when running) | http://localhost:8081 |

Stop the Docker mobile service for native Android development so it does not compete with the Metro process on the host.

## 3. Set up Android Studio

1. Open Android Studio and select **More Actions > SDK Manager** (or **Tools > SDK Manager** inside a project).
2. Under **SDK Platforms**, install the Android SDK platform needed by the Expo native build. Under **SDK Tools**, install Android SDK Platform-Tools, Android SDK Build-Tools, Android Emulator and Android SDK Command-line Tools.
3. Note the **Android SDK Location**. On a standard Windows installation this is usually `%LOCALAPPDATA%\Android\Sdk`.
4. In Windows **Edit environment variables for your account**, set `ANDROID_HOME` to the actual SDK directory. Add its `platform-tools` directory to your user `Path`. Set `JAVA_HOME` to your compatible JDK installation and add its `bin` directory to `Path` if needed.
5. Open a new PowerShell window and verify the tools:

```powershell
node --version
npm.cmd --version
java -version
adb version
```

6. In Android Studio, open **Device Manager**, select **Create Virtual Device**, choose a phone such as a Pixel, download a compatible Google Play system image, and finish creating the device.
7. Start the emulator using the play button. Wait until Android finishes booting.

```powershell
adb devices
```

The emulator should appear as a device, not as `offline`. If multiple emulators or phones are connected, select the intended device with `adb -s DEVICE_SERIAL ...` or Expo's `--device` option.

Android Studio provides the emulator and native toolchain; you do not need to create a separate Android project. Expo generates the native `mobile/app/android` directory during the first local build.

## 4. Choose how mobile connects to the API

The mobile app reads two public environment variables from `mobile/app/.env.local`:

- `EXPO_PUBLIC_API_URL`: the API base URL, without `/api/auth` or `/health`.
- `EXPO_PUBLIC_WEB_URL`: the web base URL used for email verification and password reset links.

Choose one of the following configurations. Do not combine a local API with production web URLs or vice versa. Local and production accounts/databases are separate.

### Option A — Local backend with Cloudflare Tunnel

Use this option when you want an HTTPS API URL reachable from an emulator or physical phone, including devices outside your local network.

In a second PowerShell window at the repository root, run:

```powershell
docker run --rm cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://host.docker.internal:5000
```

The tunnel prints a temporary HTTPS address ending in `.trycloudflare.com`. Keep this terminal open. The address changes when a new Quick Tunnel is created.

Open another PowerShell window at the repository root:

```powershell
notepad mobile\app\.env.local
```

Create the file if prompted and set:

```dotenv
EXPO_PUBLIC_API_URL=https://YOUR-NEW-TUNNEL.trycloudflare.com
EXPO_PUBLIC_WEB_URL=http://localhost:3000
```

Replace the entire example URL with the address printed by Cloudflare. Verify it from PowerShell (and, if necessary, the emulator's browser):

```powershell
curl.exe -i https://YOUR-NEW-TUNNEL.trycloudflare.com/health
curl.exe -i https://YOUR-NEW-TUNNEL.trycloudflare.com/api/auth/ok
```

Cloudflare exposes only the API on port 5000 in this setup. It does not expose Metro, the website, MongoDB or Mailpit. Open local verification and password reset links on the host computer, where the web application runs on port 3000.

The Quick Tunnel is temporary and publicly reachable. Use development accounts and test data, do not share secrets or session tokens, and close it when finished. A successful health check verifies connectivity, not OAuth or authentication. For Google OAuth, follow section 6.

### Option B — Local backend without Cloudflare (Android emulator or USB debugging)

Use ADB reverse to forward Android's localhost ports to your computer.

With the emulator running (or a USB-debugging-enabled phone connected):

```powershell
adb reverse tcp:5000 tcp:5000
adb reverse tcp:3000 tcp:3000
adb reverse --list
```

In `mobile/app/.env.local`:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:5000
EXPO_PUBLIC_WEB_URL=http://localhost:3000
```

For a standard Android Studio emulator, `http://10.0.2.2:5000` is also a host API address; ADB reverse with localhost keeps the local Better Auth URL consistent. Do not use ordinary localhost on a wireless physical phone without forwarding. If Android rejects cleartext HTTP traffic, use the HTTPS tunnel instead.

Repeat ADB reverse after reconnecting or restarting the device if forwarding has been lost.

### Option C — Deployed EchoSystem backend

Use the existing deployed API and website to test production connectivity and the configured Google sign-in flow:

```dotenv
EXPO_PUBLIC_API_URL=https://api.echosystem.social
EXPO_PUBLIC_WEB_URL=https://echosystem.social
```

You do not need the local API or Cloudflare for this option. It uses the deployed database; do not use destructive test actions on real user accounts.

## 5. Build and run mobile on the Android emulator

### First build

Leave Android Studio's emulator running. From a host PowerShell at the repository root:

```powershell
cd mobile/app
npm.cmd ci
npx.cmd expo run:android
```

The first build generates the native Android project, downloads Gradle dependencies, compiles the development APK, installs it on the emulator, and starts Metro. Allow Android Studio/Gradle to install missing SDK components and accept licenses if prompted.

If Expo asks you to choose a device, select the emulator you created. The app's Android package is `social.echosystem.mobile`.

The installed development build is different from Expo Go. It supports the native modules and the `echosystem://` deep link required by Google sign-in.

### Subsequent launches

If the development build is already installed, you can start Metro without rebuilding the APK:

```powershell
cd mobile/app
npx.cmd expo start --dev-client --clear
```

Press **a** in the Expo terminal to open the app on the running Android emulator, or open the installed app and connect to the development server. Keep Metro running while testing. If Metro cannot connect, try `adb reverse tcp:8081 tcp:8081`.

JavaScript and UI changes normally use Fast Refresh. Re-run `npx.cmd expo run:android` after native dependency or native configuration changes. The generated Android and iOS folders are ignored by Git.

If you want to inspect native code in Android Studio after the first build, open `mobile/app/android` and let Gradle sync. Continue to use the Expo commands above for the normal development workflow.

### When the Cloudflare URL changes

1. Copy the new HTTPS URL into `mobile/app/.env.local`.
2. Stop the existing Metro process with **Ctrl+C**.
3. Run `npx.cmd expo start --dev-client --clear` from `mobile/app`.
4. Reload or reopen the app and sign in again if needed.

The app scopes its stored authentication state to the API URL. A different tunnel hostname can therefore require signing in again. Normally an API URL change only requires restarting Metro, not rebuilding the native APK.

## 6. Google sign-in with Better Auth

The **Continue with Google** button uses Better Auth's Expo plugin to open the Google login page in the browser. Google returns to the API callback, and the flow returns to the mobile app through `echosystem://`. The app confirms the session before showing the signed-in screens.

Use the installed Android development build from section 5, not Expo Go. Expo Go cannot register EchoSystem's custom callback scheme; its Google button explains this limitation. Email/password login still works in Expo Go.

### Recommended: test against the deployed API

Set both production URLs from Option C, restart Metro, open the app and tap **Continue with Google**. The deployed API must have Google sign-in configured. You do not need to copy the Google client secret to mobile.

### Optional: configure Google OAuth on the local API

Google credentials belong only in `api/.env`. Obtain credentials through the project team or configure your own **Web application** OAuth client in Google Cloud. Configure the consent screen and authorized test users when required.

Set:

```dotenv
GOOGLE_CLIENT_ID=YOUR_WEB_OAUTH_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_WEB_OAUTH_CLIENT_SECRET
BETTER_AUTH_URL=https://YOUR-NEW-TUNNEL.trycloudflare.com
```

For the tunnel-based Google flow, register the exact callback URI in Google Cloud:

```text
https://YOUR-NEW-TUNNEL.trycloudflare.com/api/auth/callback/google
```

The API's canonical `BETTER_AUTH_URL`, the mobile API URL and Google's authorized redirect URI must agree. The API already trusts the `echosystem://` origin. If using the localhost flow instead, the API README documents the localhost callback. After changing the backend environment, recreate the API:

```powershell
docker compose up -d --no-deps --force-recreate api
```

A temporary tunnel hostname may be unsuitable for your Google Cloud OAuth configuration. If Google rejects it or the consent screen requires a verified domain, use the deployed API or a stable, authorized HTTPS development domain rather than bypassing OAuth checks. Every new Quick Tunnel hostname requires updating the matching OAuth configuration if you use it for Google login.

Changing the backend's canonical auth URL may also affect local web authentication and email links. The default Compose web client points at localhost; do not assume its browser session is interchangeable with the tunnel session. Restore `BETTER_AUTH_URL=http://localhost:5000` and recreate the API when returning to the normal local-only setup.

The mobile Google flow uses the native callback, not the older `/mobile-login` device-approval page.

### Alternative: EAS development APK

If you cannot compile locally, the existing `mobile/app/eas.json` has an Android development APK profile with the production API and web URLs. Building with EAS requires an Expo account with access to the configured EAS project.

From `mobile/app`:

```powershell
npx.cmd eas-cli login
npx.cmd eas-cli build --platform android --profile development
```

Install the resulting APK on the device or emulator (for example, `adb install path-to-development.apk`), then start Metro:

```powershell
npx.cmd expo start --dev-client --tunnel
```

To use a different backend with EAS, configure the corresponding build environment explicitly and make Metro use the same URLs. Ignored `.env.local` files are not automatically uploaded to EAS. EAS is optional for Android Studio local builds.

## 7. Expo Go on a physical phone (Docker alternative)

This is the existing workflow for quick UI and email/password testing. It does not support the native Google callback. Install Expo Go on your phone and ensure it supports the project's Expo SDK.

Start the API if testing locally, choose a reachable API URL from section 4, and set `mobile/app/.env.local`. A phone on the same network can alternatively use the host PC's LAN IPv4 address (port 5000), provided the firewall and local network allow it.

From the repository root:

```powershell
docker compose up --build --watch mobile
```

Metro runs inside Docker and uses an ngrok tunnel for the JavaScript bundle. This is separate from the Cloudflare API tunnel.

On first-time CLI login, use another terminal:

```powershell
docker compose exec mobile npx expo login --no-browser
docker compose restart mobile
docker compose logs --follow --tail 80 mobile
```

If your Expo account uses GitHub sign-in, configure a CLI password in your Expo account if needed. Each developer uses their own account; login data persists in the local `mobile_expo_home` Docker volume.

Open Expo Go and scan the latest QR code. On iPhone, sign in to the same Expo account and use the Camera app to scan the code. Both devices need internet access for the tunnel.

After changing `.env.local`, recreate the container so Metro picks up the new environment:

```powershell
docker compose up -d --build --force-recreate mobile
docker compose logs --follow --tail 80 mobile
```

Keep Compose Watch running while editing files; it syncs changes for Fast Refresh. Package changes trigger an image rebuild.

## 8. Test the application

For local email/password authentication:

1. Open **Create an account** in mobile and register a test user.
2. Open [Mailpit](http://localhost:8025) on your computer and follow the verification link.
3. Sign in on mobile with the verified account.
4. Open **My Profile** and **Profile Settings**; verify profile changes and session restoration.
5. Request a password reset with **Forgot password?** and follow the email link in the host browser.

Suggested smoke tests on the installed Android development build:

- Sign in with Google, cancel a separate sign-in attempt, restart the app to verify session persistence, and log out.
- Search music in **Discover**, browse genres from **Home**, and try **Echo Shuffle**.
- Create a review, edit/delete your own review or comment, and check likes and community feed updates.
- Use two test accounts to search for friends, send a request, accept/reject it, view friends and remove a friendship. Check the friends feed after accepting a request.
- Confirm that the mobile and web clients show the same profile and account data when connected to the same backend.

Automated checks from the repository root (Node 24):

```powershell
node --test mobile/tests/genres.test.mjs mobile/tests/google-sign-in.test.mjs
```

These checks cover genre consistency and the Google sign-in helper; they do not replace emulator or end-to-end OAuth testing.

## 9. Troubleshooting

| Problem | What to check |
| --- | --- |
| Docker engine unavailable | Start Docker Desktop and use Linux containers. |
| API unavailable | Run `docker compose ps` and `docker compose logs --tail 100 api`; check both health endpoints. |
| Port 8081 in use | Stop Docker mobile and any old Metro process before starting the host Metro server. |
| `adb` not recognized | Install Platform-Tools, fix the user Path, then reopen PowerShell. |
| Emulator not detected | Boot it in Device Manager, run `adb devices`, and restart ADB if needed. |
| Android SDK or Gradle error | Check ANDROID_HOME, JDK, SDK packages, disk space, and accept required SDK licenses. |
| PowerShell blocks npm/npx scripts | Use `npm.cmd` and `npx.cmd` as in this guide. |
| Network request failed | Check API URL and health from the device; restore ADB reverse or verify the Cloudflare process is running. |
| Cloudflare URL stopped working | Start a new tunnel, update .env.local, and restart Metro or recreate Docker mobile. |
| Google sign-in does not return | Use the installed development APK, check the canonical API URL and exact OAuth redirect URI, and verify the configured Google test user. |
| Missing verification/reset email | Confirm Mailpit is running and use the host web URL for local links. |
| App still uses an old API URL | Stop Metro, confirm the .env.local file is under mobile/app (not .env.local.txt), and restart with --clear. |
| Native module missing | Rebuild with `npx.cmd expo run:android` after installing dependencies. |

### Docker file access error on Windows

If Docker reports an additional privilege request for reading `mobile\app\Dockerfile.dev`, run from the repository root:

```powershell
docker build -t echosystem-mobile -f ./mobile/app/Dockerfile.dev ./mobile/app
docker compose up -d --no-build --force-recreate mobile
docker compose watch --no-up mobile
```

Keep Compose Watch running. In another PowerShell window at the repository root:

```powershell
docker compose logs --follow --tail 80 mobile
docker compose exec mobile npx expo whoami
```

### Stop development

Stop Metro and Cloudflare with **Ctrl+C** in their respective terminal windows. From the repository root:

```powershell
docker compose stop mobile api web mailpit
```

For a full shutdown of the local Compose stack, use `docker compose down`. Do not run `docker compose down -v` unless you intend to delete local volumes, including MongoDB data.

## 10. Project structure

| Path | Purpose |
| --- | --- |
| `mobile/app/App.js` | Main app and screen navigation |
| `mobile/app/LoginScreen.js` | Registration, login and password reset |
| `mobile/app/auth-client.js` | Better Auth client and API/web URL configuration |
| `mobile/app/google-sign-in.mjs` | Google sign-in and session confirmation |
| `mobile/app/api-client.js` | Shared API requests |
| `mobile/app/FriendsScreen.js` | Friends and friend requests |
| `mobile/app/HomeScreen.js`, `MusicScreen.js`, `ShuffleScreen.js` | Music discovery and feed |
| `mobile/app/ProfileScreen.js`, `ProfileSettingsScreen.js` | Profile and settings |
| `mobile/app/app.json` | Expo configuration, package and deep-link scheme |
| `mobile/app/eas.json` | EAS development build configuration |
| `mobile/tests/` | Mobile automated checks |
| `mobile/figma/` | Design documentation |

For general web and backend development, see the [root README](../README.md) and [API README](../api/README.md).
