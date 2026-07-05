/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppButton, appButtonClassName } from "./AppButton.js";
import { Button } from "./button.js";

describe("AppButton", () => {
  it("keeps the compatibility class and default button type", () => {
    render(<AppButton className="icon-button">Refresh</AppButton>);

    const button = screen.getByRole("button", { name: "Refresh" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("app-button", "icon-button", "border-input", "bg-background");
  });

  it("maps legacy variants to shadcn button variants", () => {
    render(
      <>
        <AppButton variant="primary">Save</AppButton>
        <AppButton variant="secondary">Retry</AppButton>
        <AppButton variant="danger">Delete</AppButton>
      </>,
    );

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Retry" })).toHaveClass("bg-secondary");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("bg-destructive");
  });

  it("supports the shadcn asChild composition path", () => {
    render(
      <Button asChild>
        <a href="#target">Open</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Open" });
    expect(link).toHaveAttribute("href", "#target");
    expect(link).toHaveAttribute("data-slot", "button");
  });

  it("defaults direct button usage to non-submit without leaking type through asChild", () => {
    render(
      <>
        <Button>Plain</Button>
        <Button asChild>
          <a href="#child">Child</a>
        </Button>
      </>,
    );

    expect(screen.getByRole("button", { name: "Plain" })).toHaveAttribute("type", "button");
    expect(screen.getByRole("link", { name: "Child" })).not.toHaveAttribute("type");
  });

  it("merges conflicting compatibility classes predictably", () => {
    expect(appButtonClassName("px-2 px-4")).toBe("app-button px-4");
  });
});
