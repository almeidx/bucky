/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "./checkbox.js";
import { Input } from "./input.js";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "./native-select.js";
import { Textarea } from "./textarea.js";

describe("form control primitives", () => {
  it("renders shadcn-style input controls with predictable slots and merged classes", () => {
    render(<Input aria-label="Bucket" className="px-2 px-4" defaultValue="logs" />);

    const input = screen.getByRole("textbox", { name: "Bucket" });
    expect(input).toHaveAttribute("data-slot", "input");
    expect(input).toHaveClass("border-input", "px-4");
    expect(input).not.toHaveClass("px-2");
    expect(input).toHaveValue("logs");
  });

  it("renders shadcn-style textareas with predictable slots and merged classes", () => {
    render(<Textarea aria-label="Metadata" className="min-h-12 min-h-24" defaultValue="x: y" />);

    const textarea = screen.getByRole("textbox", { name: "Metadata" });
    expect(textarea).toHaveAttribute("data-slot", "textarea");
    expect(textarea).toHaveClass("border-input", "min-h-24");
    expect(textarea).not.toHaveClass("min-h-12");
    expect(textarea).toHaveValue("x: y");
  });

  it("renders native selects with predictable slots and merged classes", () => {
    render(
      <NativeSelect aria-label="Policy" className="px-2 px-4" defaultValue="skip">
        <NativeSelectOptGroup label="Policies">
          <NativeSelectOption value="cancel">Cancel</NativeSelectOption>
          <NativeSelectOption value="skip">Skip</NativeSelectOption>
        </NativeSelectOptGroup>
      </NativeSelect>,
    );

    const select = screen.getByRole("combobox", { name: "Policy" });
    expect(select).toHaveAttribute("data-slot", "native-select");
    expect(select.parentElement).toHaveAttribute("data-slot", "native-select-wrapper");
    expect(select.parentElement).toHaveClass("px-4");
    expect(select.parentElement).not.toHaveClass("px-2");
    expect(screen.getByRole("group", { name: "Policies" })).toHaveAttribute(
      "data-slot",
      "native-select-optgroup",
    );
    expect(screen.getByRole("option", { name: "Cancel" })).toHaveAttribute(
      "data-slot",
      "native-select-option",
    );
    expect(select).toHaveValue("skip");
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
