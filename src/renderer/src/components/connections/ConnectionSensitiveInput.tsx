import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactElement } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../ui/input-group.js";

interface ConnectionSensitiveInputProps extends Omit<ComponentProps<"input">, "id" | "type"> {
  id: string;
  visibilityLabel: string;
}

export function ConnectionSensitiveInput({
  autoCapitalize = "none",
  autoComplete = "off",
  autoCorrect = "off",
  spellCheck = false,
  visibilityLabel,
  ...props
}: ConnectionSensitiveInputProps): ReactElement {
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;

  return (
    <InputGroup>
      <InputGroupInput
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={autoCorrect}
        spellCheck={spellCheck}
        type={visible ? "text" : "password"}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-controls={props.id}
          aria-label={`${visible ? "Hide" : "Show"} ${visibilityLabel}`}
          aria-pressed={visible}
          size="icon-xs"
          onClick={() => setVisible((current) => !current)}
        >
          <VisibilityIcon aria-hidden="true" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
