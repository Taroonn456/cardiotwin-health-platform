import { describe, expect, it } from "vitest";
import { signupSchema, isValidMobile, validateEcgFile } from "@/lib/validation";

const base = {
  fullName: "Asha Rao", countryCode: "+91", mobile: "9876543210", age: "34", email: "asha@example.com",
  location: "Chennai", password: "Strong#Pass1", confirmPassword: "Strong#Pass1", consent: true,
};
const err = (v: object, path: string) =>
  signupSchema.safeParse({ ...base, ...v }).error?.issues.some((i) => i.path[0] === path) ?? false;

describe("signup rules", () => {
  it("accepts a valid registration", () => expect(signupSchema.safeParse(base).success).toBe(true));
  it("rejects a 1-character name", () => expect(err({ fullName: "A" }, "fullName")).toBe(true));
  it("rejects a name with digits", () => expect(err({ fullName: "Asha123" }, "fullName")).toBe(true));
  it("rejects age 17 and 121, and non-integers", () => {
    expect(err({ age: "17" }, "age")).toBe(true);
    expect(err({ age: "121" }, "age")).toBe(true);
    expect(err({ age: "30.5" }, "age")).toBe(true);
  });
  it("accepts ages 18 and 120", () => {
    expect(err({ age: "18" }, "age")).toBe(false);
    expect(err({ age: "120" }, "age")).toBe(false);
  });
  it("validates Indian mobile numbers", () => {
    expect(isValidMobile("+91", "9876543210")).toBe(true);
    expect(isValidMobile("+91", "1234567890")).toBe(false);
    expect(isValidMobile("+91", "98765")).toBe(false);
  });
  it("requires password complexity", () => {
    expect(err({ password: "weakpass", confirmPassword: "weakpass" }, "password")).toBe(true);
    expect(err({ password: "NoSpecial1", confirmPassword: "NoSpecial1" }, "password")).toBe(true);
  });
  it("requires matching confirmation", () => expect(err({ confirmPassword: "Other#Pass1" }, "confirmPassword")).toBe(true));
  it("requires location and consent", () => {
    expect(err({ location: "" }, "location")).toBe(true);
    expect(err({ consent: false }, "consent")).toBe(true);
  });
  it("rejects bad email", () => expect(err({ email: "nope@" }, "email")).toBe(true));
});

describe("ECG file rules", () => {
  it("accepts csv under 20MB", () => expect(validateEcgFile("a.csv", 1000)).toBeNull());
  it("rejects exe", () => expect(validateEcgFile("a.exe", 1000)).not.toBeNull());
  it("rejects files over 20MB", () => expect(validateEcgFile("a.csv", 21 * 1024 * 1024)).not.toBeNull());
});
