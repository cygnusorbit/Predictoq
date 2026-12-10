// Safety net for every test that empties tables. Tests may only touch a local database named *test*.
// Without this, live DB_* variables left in the shell would let a test run delete live data.
type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export function assertTestDatabase(env: Env = process.env): void {
  const host = env.DB_HOST ?? "";
  const name = env.DB_NAME ?? "";
  const problems: string[] = [];
  if (!/test/i.test(name)) problems.push(`database name "${name}" does not contain "test"`);
  if (!LOCAL_HOSTS.has(host)) problems.push(`host "${host}" is not local`);
  if (problems.length === 0) return;
  throw new Error(
    `Refusing to run tests: ${problems.join(" and ")}. Tests delete data, so they only run on a local database ` +
      `named like predictor_test (see .env.test). Check that no DB_* variables are exported in this shell (run: env | grep ^DB_).`,
  );
}
