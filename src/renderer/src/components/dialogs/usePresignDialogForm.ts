import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import { formatCount } from "../../../../shared/modelFormatting.js";

export interface PresignDialogFormValues {
  expires: number | "";
  filename: string;
}

interface UsePresignDialogFormOptions {
  confirmPresign(): void | Promise<void>;
  expires: number;
  filename: string;
}

export function usePresignDialogForm({
  confirmPresign,
  expires,
  filename,
}: UsePresignDialogFormOptions) {
  const form = useForm({
    defaultValues: presignDialogFormValues({ expires, filename }),
    onSubmit: async () => {
      if (presignExpiryErrorMessage(form.state.values.expires) === undefined) {
        await confirmPresign();
      }
    },
  });

  useEffect(() => {
    const nextValues = presignDialogFormValues({ expires, filename });
    if (!Object.is(form.state.values.expires, nextValues.expires)) {
      form.setFieldValue("expires", nextValues.expires);
    }
    if (form.state.values.filename !== nextValues.filename) {
      form.setFieldValue("filename", nextValues.filename);
    }
  }, [expires, filename, form]);

  return form;
}

export type PresignDialogFormApi = ReturnType<typeof usePresignDialogForm>;

export function presignDialogFormValues({
  expires,
  filename,
}: {
  expires: number;
  filename: string;
}): PresignDialogFormValues {
  return {
    expires: Number.isFinite(expires) ? expires : "",
    filename,
  };
}

export function presignExpiryFieldValue(value: string): PresignDialogFormValues["expires"] {
  return value === "" ? "" : Number(value);
}

export function presignExpiryDialogValue(value: PresignDialogFormValues["expires"]): number {
  return value === "" ? Number.NaN : value;
}

export function presignExpiryErrorMessage(
  value: PresignDialogFormValues["expires"],
): string | undefined {
  if (value === "" || !Number.isFinite(value)) {
    return "Enter an expiration in whole seconds.";
  }
  if (!Number.isInteger(value)) {
    return "Enter a whole number of seconds.";
  }
  if (value < 1 || value > MAX_SIGV4_PRESIGN_SECONDS) {
    return `Enter a value from 1 to ${formatCount(MAX_SIGV4_PRESIGN_SECONDS)} seconds.`;
  }
  return undefined;
}
