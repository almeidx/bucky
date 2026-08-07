/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { StatusWarningStack, type StatusWarning } from "./StatusWarningStack.js";

const warnings: StatusWarning[] = [
  {
    key: "runtime",
    kind: "runtime",
    message: "Desktop integration fallback active.",
  },
  {
    key: "tls",
    kind: "tls",
    message: "TLS verification is disabled for this connection.",
  },
  {
    key: "http",
    kind: "http",
    message: "This endpoint sends credentials over unencrypted HTTP.",
  },
];

describe("StatusWarningStack", () => {
  afterEach(() => {
    cleanup();
  });

  it("groups simultaneous warnings with distinct alert labels and stock actions", () => {
    render(<StatusWarningStack warnings={warnings} onDismiss={vi.fn<(key: string) => void>()} />);

    const region = screen.getByRole("region", { name: "Workspace warnings" });
    const alerts = within(region).getAllByRole("alert");
    expect(alerts).toHaveLength(3);
    expect(alerts[0]).toHaveAccessibleName("Runtime warning");
    expect(alerts[1]).toHaveAccessibleName("TLS verification disabled");
    expect(alerts[2]).toHaveAccessibleName("Unencrypted credential transport");
    expect(alerts[1]).toHaveAccessibleDescription(
      "TLS verification is disabled for this connection.",
    );
    expect(alerts[2]).toHaveAttribute("data-warning-kind", "http");
    expect(within(region).getAllByRole("button", { name: /^Dismiss warning:/u })).toHaveLength(3);
  });

  it("dismisses warnings from the keyboard and moves focus to the next warning", async () => {
    const user = userEvent.setup();

    function WarningHarness() {
      const [items, setItems] = useState(warnings);
      return (
        <StatusWarningStack
          warnings={items}
          onDismiss={(key) => setItems((current) => current.filter((item) => item.key !== key))}
        />
      );
    }

    render(<WarningHarness />);
    const tlsDismiss = screen.getByRole("button", {
      name: "Dismiss warning: TLS verification is disabled for this connection.",
    });
    tlsDismiss.focus();
    await user.keyboard("{Enter}");

    expect(
      screen.queryByText("TLS verification is disabled for this connection."),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: "Dismiss warning: This endpoint sends credentials over unencrypted HTTP.",
        }),
      ).toHaveFocus(),
    );
  });

  it("does not render an empty warning region", () => {
    const { container } = render(
      <StatusWarningStack warnings={[]} onDismiss={vi.fn<(key: string) => void>()} />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("region", { name: "Workspace warnings" })).not.toBeInTheDocument();
  });
});
