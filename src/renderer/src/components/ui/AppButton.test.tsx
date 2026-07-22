/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppButton, appButtonClassName } from "./AppButton.js";
import { Button, buttonVariants } from "./button.js";

describe("AppButton", () => {
  it("keeps the compatibility class and default button type", () => {
    render(<AppButton className="icon-button">Refresh</AppButton>);

    const button = screen.getByRole("button", { name: "Refresh" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("app-button", "icon-button", "border-border");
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
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("bg-destructive/10");
  });

  it("marks compatibility icons for shadcn spacing", () => {
    render(<AppButton icon={<svg data-testid="refresh-icon" />}>Refresh</AppButton>);

    expect(screen.getByTestId("refresh-icon")).toHaveAttribute("data-icon", "inline-start");
  });

  it("styles semantic links through the Base UI button variant helper", () => {
    render(
      <a className={buttonVariants({ variant: "outline" })} href="#target">
        Open
      </a>,
    );

    const link = screen.getByRole("link", { name: "Open" });
    expect(link).toHaveAttribute("href", "#target");
    expect(link).toHaveClass("border-border");
  });

  it("defaults direct button usage to non-submit", () => {
    render(<Button>Plain</Button>);

    expect(screen.getByRole("button", { name: "Plain" })).toHaveAttribute("type", "button");
  });

  it("merges conflicting compatibility classes predictably", () => {
    expect(appButtonClassName("px-2 px-4")).toBe("app-button px-4");
  });
});
