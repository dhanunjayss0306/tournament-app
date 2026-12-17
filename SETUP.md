# Do4You setup checklist

The app starts with no tournaments or scores. A Main Admin can create at most one tournament and one upcoming match for each sport. A match changes to Live only after a scorer records the first point, ball, goal, or minute.

## Firebase and Main Admin

1. Create a Firebase project, add a Web App, enable Google sign-in, and create a Realtime Database.
2. Copy the Web App config into `firebase-config.js`. Add the public Google Form URL to `window.TA_VOLUNTEER_FORM_URL` in that file. The web config is public; do not put service credentials or the form secret there.
3. Add the GitHub Pages site and any custom domain to Firebase Authentication's authorized domains.
4. Install the Firebase CLI, run `firebase use --add` from this app folder, set the secret with `firebase functions:secrets:set VOLUNTEER_FORM_SECRET`, then deploy the database rules and account functions with `firebase deploy --only database,functions`.
5. Sign in once with the Google account that will be Main Admin. Set up Application Default Credentials for the Firebase project, set `MAIN_ADMIN_EMAIL` to that account's email, and run `node functions/scripts/set-main-admin.js` from this folder. Sign out and back in to refresh the claim.

## Automatic Volunteer Host account setup

1. Make a Google Form that collects the applicant's verified Google email. In its confirmation message, link back to the app's `login.html` page.
2. In the Google Form response spreadsheet, add `apps-script/volunteer-form.gs` and create an installable `On form submit` trigger for `approveVolunteerFromForm`.
3. Set the Apps Script project properties `APPROVAL_ENDPOINT` to the deployed `approveVolunteerFromForm` URL and `VOLUNTEER_FORM_SECRET` to the same value configured for Cloud Functions.
4. Applicants use the form and then sign in with the same Google account. The form service approves the email; the account function assigns Volunteer Host on sign-in. After the volunteer has signed in once, the Main Admin can enter their email in the assignment panel after creating the match.

Player accounts are created on first Google sign-in and receive the Player role. Role claims are set by the trusted Cloud Functions/Admin SDK service. The browser never lets a user select their own role.

## Match setup

Create up to one tournament per sport. Enter both actual participants and the sport settings. This creates one Upcoming fixture with a generated join ID and match code. Scoring begins only after an assigned Main Admin or Volunteer Host enters that code and records play.

The repository does not contain your Firebase project values, Main Admin email, Google Form URL, or form secret. Those are the remaining owner setup values. Firebase Cloud Functions deployment may require the Firebase project to be on the Blaze plan; check the current billing setup for your project before deploying.
