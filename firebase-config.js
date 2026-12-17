/* Do4You, Firebase config.
   This file intentionally contains no project values. The app works locally:
   all scores, tournaments, fixtures, registrations and winners are saved
   in the browser (localStorage) on this device.

   To enable Google Auth and live sync:
   1. Create a Firebase project at console.firebase.google.com.
   2. Add a Web App, enable Google under Authentication, and create a Realtime Database.
   3. Set role custom claims (main-admin, volunteer-host, player) from a trusted
      Admin SDK environment. Store volunteer assignments at
      matchAssignments/{uid}/{matchId}: true. Never grant roles from this client.
   4. Review and deploy database.rules.json before enabling writes.
   5. Copy the web app config object here and set window.TA_FIREBASE_CONFIG
      to it, for example:
         window.TA_FIREBASE_CONFIG = {
           apiKey: "PASTE_YOUR_API_KEY_HERE",
           authDomain: "your-project.firebaseapp.com",
           databaseURL: "https://your-project-default-rtdb.firebaseio.com",
           projectId: "your-project",
           storageBucket: "your-project.appspot.com",
           messagingSenderId: "000000000000",
           appId: "1:000000000000:web:0000000000000000000000"
         };
   6. Add the Google Form URL below and follow SETUP.md for account provisioning.
   Do not commit real project values to a public repo. Keep this file empty until setup.
*/

window.TA_FIREBASE_CONFIG = null;
window.TA_VOLUNTEER_FORM_URL = '';
