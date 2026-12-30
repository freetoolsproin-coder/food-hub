export const isStaffApp = () => navigator.userAgent.includes(' FoodHubStaff/');

// The Android shell handles only its two document actions on the authenticated staff page.
export function runStaffAction(kind, payload) {
  if (!isStaffApp()) return false;
  if (window.foodHubStaffJob) return true;
  window.foodHubStaffJob = { kind, ...payload };
  window.location.assign(`foodhub-staff://${kind}`);
  return true;
}
