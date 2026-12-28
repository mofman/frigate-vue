import { describe, expect, it } from "vitest";
import { validateForm } from "@/settings/validate";
import type { FormSchema } from "@/settings/formTypes";

const schema: FormSchema = {
  type: "object",
  required: ["host"],
  properties: {
    host: { type: "string" },
    port: { type: ["integer", "null"], minimum: 1 },
    logs: { type: "object", additionalProperties: { type: "string" } },
  },
};
const translate = (keyword: string, params: Record<string, unknown>) =>
  keyword === "minimum" ? `min ${String(params.limit)}` : undefined;

describe("validateForm", () => {
  it("accepts valid data and nulls", () => {
    expect(validateForm(schema, { host: "a", port: null }, translate)).toEqual(
      {},
    );
  });

  it("keys errors by path and translates them", () => {
    const errors = validateForm(
      schema,
      { port: 0, logs: { "frigate.record": 1 } },
      translate,
    );
    expect(Object.keys(errors).sort()).toEqual([
      "host",
      "logs/frigate.record",
      "port",
    ]);
    expect(errors.port).toEqual(["min 1"]);
  });

  it("collects custom errors on fields missing from the data", () => {
    const errors = validateForm(schema, { host: "a" }, translate, (_, e) => {
      const logs = e.logs as { role: { addError: (m: string) => void } };
      logs.role.addError("bad");
      return e;
    });
    expect(errors).toEqual({ "logs/role": ["bad"] });
  });
});
