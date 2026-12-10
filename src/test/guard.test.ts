import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./guard";

describe("assertTestDatabase", () => {
  it("accepts the local test database", () => {
    expect(() => assertTestDatabase({ DB_HOST: "127.0.0.1", DB_NAME: "predictor_test" })).not.toThrow();
    expect(() => assertTestDatabase({ DB_HOST: "localhost", DB_NAME: "Predictor_Test" })).not.toThrow();
  });

  it("refuses a database whose name has no test in it", () => {
    expect(() => assertTestDatabase({ DB_HOST: "127.0.0.1", DB_NAME: "predictoq" })).toThrow(/does not contain "test"/);
  });

  it("refuses a remote host even when the name says test", () => {
    expect(() => assertTestDatabase({ DB_HOST: "srv2050.hstgr.io", DB_NAME: "predictor_test" })).toThrow(/not local/);
  });

  it("refuses the live settings and reports both problems", () => {
    expect(() => assertTestDatabase({ DB_HOST: "srv2050.hstgr.io", DB_NAME: "u472824187_predictoq" })).toThrow(
      /does not contain "test" and host .* is not local/,
    );
  });

  it("refuses when nothing is set", () => {
    expect(() => assertTestDatabase({})).toThrow(/Refusing to run tests/);
  });
});
