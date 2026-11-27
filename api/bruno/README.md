# EchoSystem Bruno demo

Open this folder as a collection in Bruno. Select Local or Production.

## Prepare your environment

Duplicate the selected environment and name the copy Local.private or
Production.private. Add email and password for a dedicated, already verified
email/password demo account. Private environment files are ignored by Git.
Keep Bruno cookies enabled so login authenticates subsequent requests.

The default Deezer track ID is 3135556. Choose a track the demo account has
not reviewed. A duplicate review returns 409. Change trackId in the private
environment if you want to preserve an existing review.

## Present the core demo

Run the requests in 01 - Core demo in numbered order, or run that folder
through Bruno's collection runner. The expected status codes are asserted,
including 400 for invalid ratings, 404 after deletion, and 401 after logout.

Requests capture user, profile, review and comment IDs as temporary runtime
variables. Cleanup deletes the review and comment created during this run.
The saved song remains in the database, matching normal API behavior.
A new run clears the captured review ID before creation, so a failed create
cannot accidentally target a review from an earlier run.

Useful presentation stops are login and profile, music search, review create
and edit, idempotent liking, comments, and the community feed. Finish with
cleanup and logout. If interrupted after creation, run the cleanup requests
before starting a new run.

The suite writes real demo content to the selected environment. Use a
dedicated account when selecting Production. Run only the Core demo folder
for a predictable ordered flow.

## Provider checks

02 - Optional provider checks exercises MusicBrainz discovery and Surprise Me.
Run these separately. They require HTTP 200 to pass. Provider errors and a
Surprise Me 404 are displayed as failures, since they do not demonstrate a
successful discovery result.

The core music search and review creation also depend on Deezer availability.
First-time song saving may wait for optional MusicBrainz enrichment.

Email verification, Google browser redirects, password-reset emails, and
account deletion are demonstrated separately through their interactive flows.

## CLI

With Bruno CLI installed, run from this directory:

```sh
bru run "01 - Core demo" --env Local.private --bail
```

The private environment must contain email and password. Cookie handling
must be enabled in the runner.
