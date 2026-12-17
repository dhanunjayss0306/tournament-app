/**
 * Attach approveVolunteerFromForm to the Google Form response spreadsheet's
 * installable "On form submit" trigger. Set both Script Properties before use:
 *   APPROVAL_ENDPOINT = deployed approveVolunteerFromForm HTTPS URL
 *   VOLUNTEER_FORM_SECRET = the same secret configured for Cloud Functions
 * Collect the applicant email with Google Forms' verified email collection.
 */
function approveVolunteerFromForm(e) {
  const props = PropertiesService.getScriptProperties();
  const endpoint = props.getProperty('APPROVAL_ENDPOINT');
  const secret = props.getProperty('VOLUNTEER_FORM_SECRET');
  const values = (e && e.namedValues) || {};
  const emailAnswers = values['Email Address'] || values['Email'] || values['Email address'] || [];
  const email = Array.isArray(emailAnswers) ? emailAnswers[0] : emailAnswers;
  if (!endpoint || !secret || !email) throw new Error('Set endpoint, secret, and a required email question first.');

  const response = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + secret },
    payload: JSON.stringify({ email: String(email).trim() }),
    muteHttpExceptions: true
  });
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    throw new Error('Volunteer account provisioning failed with HTTP ' + response.getResponseCode() + '.');
  }
}
