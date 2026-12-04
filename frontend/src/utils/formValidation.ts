import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { ZodTypeAny } from 'zod';

/**
 * Validates React Hook Form data against a Zod schema and maps any field errors
 * onto React Hook Form's setError without requiring external resolver packages.
 */
export function validateWithZod<T extends FieldValues>(
  schema: ZodTypeAny,
  values: T,
  setError: UseFormSetError<T>
): boolean {
  const result = schema.safeParse(values);
  if (result.success) {
    return true;
  }

  for (const issue of result.error.issues) {
    const field = issue.path[0] as Path<T> | undefined;
    if (field) {
      setError(field, { type: 'manual', message: issue.message });
    }
  }
  return false;
}
