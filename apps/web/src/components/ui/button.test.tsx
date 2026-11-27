// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
import { Button } from "./button";
describe("Button", () => {
  it("supports keyboard-accessible native behavior and disabled submissions", () => {
    const click = vi.fn();
    const { rerender } = render(<Button onClick={click}>Save changes</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(click).toHaveBeenCalledOnce();
    rerender(
      <Button onClick={click} disabled>
        Save changes
      </Button>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(click).toHaveBeenCalledOnce();
  });
});
