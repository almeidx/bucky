import {
  cloneElement,
  isValidElement,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils.js";
import { Button, type ButtonProps } from "./button.js";

export type AppButtonVariant = "default" | "secondary" | "primary" | "danger";

export interface AppButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  className?: ButtonProps["className"];
  icon?: ReactNode;
  size?: ButtonProps["size"];
  variant?: AppButtonVariant;
}

export function AppButton({
  children,
  className,
  icon,
  size,
  type = "button",
  variant = "default",
  ...props
}: AppButtonProps): ReactElement {
  return (
    <Button
      className={appButtonClassName(className)}
      size={size}
      type={type}
      variant={appButtonVariant(variant)}
      {...props}
    >
      {withInlineStartIcon(icon)}
      {children}
    </Button>
  );
}

function withInlineStartIcon(icon: ReactNode): ReactNode {
  if (!isValidElement(icon)) {
    return icon;
  }

  return cloneElement(icon as ReactElement<{ "data-icon"?: string }>, {
    "data-icon": "inline-start",
  });
}

export function appButtonClassName(className: ButtonProps["className"]): string {
  return cn("app-button", className);
}

function appButtonVariant(variant: AppButtonVariant): ButtonProps["variant"] {
  if (variant === "primary") {
    return "default";
  }

  if (variant === "danger") {
    return "destructive";
  }

  if (variant === "secondary") {
    return "secondary";
  }

  return "outline";
}
