import { z } from "zod";

export const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)", pattern: /^[6-9]\d{9}$/, hint: "10 digits starting with 6–9" },
  { code: "+1", label: "US/Canada (+1)", pattern: /^[2-9]\d{9}$/, hint: "10 digits" },
  { code: "+44", label: "UK (+44)", pattern: /^7\d{9}$/, hint: "10 digits starting with 7" },
  { code: "+61", label: "Australia (+61)", pattern: /^4\d{8}$/, hint: "9 digits starting with 4" },
  { code: "+971", label: "UAE (+971)", pattern: /^5\d{8}$/, hint: "9 digits starting with 5" },
  { code: "+65", label: "Singapore (+65)", pattern: /^[89]\d{7}$/, hint: "8 digits starting with 8 or 9" },
] as const;

export function isValidMobile(countryCode: string, mobile: string): boolean {
  const c = COUNTRY_CODES.find((x) => x.code === countryCode);
  return !!c && c.pattern.test(mobile);
}

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be under 100 characters")
  .regex(/^[\p{L}][\p{L}\s.'-]*$/u, "Use letters, spaces, apostrophes, dots or hyphens only");

export const emailSchema = z.string().trim().min(1, "Email is required").email("Enter a valid email address").max(255);

export const passwordSchema = z
  .string()
  .min(8, "At least 8 characters")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/\d/, "Include a number")
  .regex(/[^A-Za-z0-9]/, "Include a special character");

const ageSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Age must be a whole number")
  .refine((v) => Number(v) >= 18 && Number(v) <= 120, "Age must be between 18 and 120");

const profileBase = {
  fullName: nameSchema,
  countryCode: z.string(),
  mobile: z.string().trim().regex(/^\d+$/, "Digits only"),
  age: ageSchema,
  location: z.string().trim().min(2, "Location is required").max(120),
};

function mobileRefine<T extends { countryCode: string; mobile: string }>(d: T, ctx: z.RefinementCtx) {
  if (!isValidMobile(d.countryCode, d.mobile)) {
    const hint = COUNTRY_CODES.find((x) => x.code === d.countryCode)?.hint ?? "valid number";
    ctx.addIssue({ code: "custom", path: ["mobile"], message: `Enter a valid mobile number (${hint})` });
  }
}

export const profileSchema = z.object({ ...profileBase, email: emailSchema }).superRefine(mobileRefine);

export const signupSchema = z
  .object({
    ...profileBase,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
    consent: z.boolean().refine((v) => v, "You must accept the terms and privacy policy"),
  })
  .superRefine((d, ctx) => {
    mobileRefine(d, ctx);
    if (d.password !== d.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match" });
  });

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Password is required") });

export type SignupValues = z.infer<typeof signupSchema>;
export type ProfileValues = z.infer<typeof profileSchema>;

export const ECG_ALLOWED_EXT = ["csv", "txt", "json", "dat", "hea", "edf", "xml", "pdf", "png", "jpg", "jpeg"];
export const ECG_MAX_BYTES = 20 * 1024 * 1024;
export function validateEcgFile(name: string, size: number): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (!ECG_ALLOWED_EXT.includes(ext)) return `Unsupported file type .${ext}. Allowed: ${ECG_ALLOWED_EXT.join(", ")}`;
  if (size <= 0) return "File is empty";
  if (size > ECG_MAX_BYTES) return "File is larger than 20 MB";
  return null;
}
