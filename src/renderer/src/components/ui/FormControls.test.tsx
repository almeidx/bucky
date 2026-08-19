/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "./checkbox.js";
import { Input } from "./input.js";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "./native-select.js";
import { Textarea } from "./textarea.js";

interface SlottedDescendant {
  role: string;
  name: string;
  slot: string;
}

interface ControlCase {
  label: string;
  ui: ReactElement;
  role: string;
  name: string;
  slot: string;
  classTarget: (control: HTMLElement) => HTMLElement | null;
  classTargetSlot: string;
  presentClasses: string[];
  absentClass: string;
  value: string;
  descendants: SlottedDescendant[];
}

const controlCases: ControlCase[] = [
  {
    label: "input",
    ui: <Input aria-label="Bucket" className="px-2 px-4" defaultValue="logs" />,
    role: "textbox",
    name: "Bucket",
    slot: "input",
    classTarget: (control) => control,
    classTargetSlot: "input",
    presentClasses: ["border-input", "px-4"],
    absentClass: "px-2",
    value: "logs",
    descendants: [],
  },
  {
    label: "textarea",
    ui: <Textarea aria-label="Metadata" className="min-h-12 min-h-24" defaultValue="x: y" />,
    role: "textbox",
    name: "Metadata",
    slot: "textarea",
    classTarget: (control) => control,
    classTargetSlot: "textarea",
    presentClasses: ["border-input", "min-h-24"],
    absentClass: "min-h-12",
    value: "x: y",
    descendants: [],
  },
  {
    label: "native select",
    ui: (
      <NativeSelect aria-label="Policy" className="px-2 px-4" defaultValue="skip">
        <NativeSelectOptGroup label="Policies">
          <NativeSelectOption value="cancel">Cancel</NativeSelectOption>
          <NativeSelectOption value="skip">Skip</NativeSelectOption>
        </NativeSelectOptGroup>
      </NativeSelect>
    ),
    role: "combobox",
    name: "Policy",
    slot: "native-select",
    classTarget: (control) => control.parentElement,
    classTargetSlot: "native-select-wrapper",
    presentClasses: ["px-4"],
    absentClass: "px-2",
    value: "skip",
    descendants: [
      { role: "group", name: "Policies", slot: "native-select-optgroup" },
      { role: "option", name: "Cancel", slot: "native-select-option" },
    ],
  },
];

describe("form control primitives", () => {
  it.each(controlCases)("renders $label with predictable slots and merged classes", (testCase) => {
    render(testCase.ui);

    const control = screen.getByRole(testCase.role, { name: testCase.name });
    expect(control).toHaveAttribute("data-slot", testCase.slot);

    const classTarget = testCase.classTarget(control);
    expect(classTarget).toHaveAttribute("data-slot", testCase.classTargetSlot);
    expect(classTarget).toHaveClass(...testCase.presentClasses);
    expect(classTarget).not.toHaveClass(testCase.absentClass);
    expect(control).toHaveValue(testCase.value);

    for (const descendant of testCase.descendants) {
      expect(screen.getByRole(descendant.role, { name: descendant.name })).toHaveAttribute(
        "data-slot",
        descendant.slot,
      );
    }
  });

  it("renders Base UI checkboxes with predictable root, indicator, and input contracts", () => {
    render(<Checkbox aria-label="Verbose logging" defaultChecked />);

    const checkbox = screen.getByRole("checkbox", { name: "Verbose logging" });
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("aria-checked", "true");
    expect(checkbox).toHaveAttribute("data-checked");
    expect(checkbox).toHaveClass("border-input", "data-checked:bg-primary");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"]')).toBeInTheDocument();
    expect(checkbox).toBeChecked();

    const input = document.querySelector('input[type="checkbox"]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(input).toBeChecked();
  });
});
