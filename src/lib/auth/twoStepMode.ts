/** Two-step sign-in is for the live site only. `npm run dev` and tests (NODE_ENV not "production") skip it. */
export function twoStepApplies(): boolean {
  return process.env.NODE_ENV === "production";
}
