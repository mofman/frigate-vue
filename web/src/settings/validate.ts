/** Schema validation for the settings forms, with translated messages. */
import Ajv2020, {
  type ErrorObject,
  type ValidateFunction,
} from "ajv/dist/2020";
import type { FormSchema, FormValidation } from "@/settings/formTypes";

/** Messages keyed by field path, see pathKey(). */
export type FieldErrors = Record<string, string[]>;

type Translate = (
  keyword: string,
  params: Record<string, unknown>,
) => string | undefined;

type CustomValidation = (
  data: unknown,
  errors: FormValidation,
) => FormValidation;

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
  validateFormats: false,
});
const compiled = new WeakMap<FormSchema, ValidateFunction>();

// config keys may contain dots, eg logger names, so paths join on a slash
export function pathKey(path: readonly (string | number)[]): string {
  return path.join("/");
}

function errorPath(error: ErrorObject): string {
  const path = error.instancePath
    .split("/")
    .slice(1)
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
  if (error.keyword === "required") {
    path.push(String(error.params.missingProperty));
  }
  return pathKey(path);
}

function add(errors: FieldErrors, key: string, message: string) {
  const list = (errors[key] ??= []);
  if (!list.includes(message)) list.push(message);
}

/** A collector whose nested fields exist on demand, whatever the data holds. */
function collector(
  errors: FieldErrors,
  path: (string | number)[] = [],
): FormValidation {
  const children = new Map<string, FormValidation>();
  return new Proxy(
    {
      addError: (message: string) => add(errors, pathKey(path), message),
    } as FormValidation,
    {
      get(target, key) {
        if (typeof key === "symbol") return undefined;
        if (key in target) return target[key];
        let child = children.get(key);
        if (!child) {
          child = collector(errors, [...path, key]);
          children.set(key, child);
        }
        return child;
      },
    },
  );
}

export function validateForm(
  schema: FormSchema,
  data: unknown,
  translate: Translate,
  custom?: CustomValidation,
): FieldErrors {
  let validate = compiled.get(schema);
  if (!validate) {
    validate = ajv.compile(schema);
    compiled.set(schema, validate);
  }

  const errors: FieldErrors = {};
  validate(data);
  for (const error of validate.errors ?? []) {
    const message =
      translate(error.keyword, error.params) ?? error.message ?? error.keyword;
    add(errors, errorPath(error), message);
  }
  custom?.(data, collector(errors));
  return errors;
}
