import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en/agentPerformance.json";
import { PeriodPicker } from "./PeriodPicker";

afterEach(cleanup);

function openCustom() {
  const onChange = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={{ agentPerformance: messages }}>
      <PeriodPicker value={{ kind: "days", days: 30 }} onChange={onChange} />
    </NextIntlClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Period: 30 days" }));
  fireEvent.click(screen.getByRole("button", { name: "Custom range…" }));
  return onChange;
}

const setRange = (from: string, to: string) => {
  fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
};

it("applies a valid range and returns focus to the trigger", () => {
  const onChange = openCustom();
  expect(screen.getByLabelText("From")).toHaveFocus();
  setRange("2026-01-01", "2026-01-07");
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith({ kind: "custom", from: "2026-01-01", to: "2026-01-07" });
  expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Period: 30 days" })).toHaveFocus();
});

it("explains a reversed range and does not apply it", () => {
  const onChange = openCustom();
  setRange("2026-01-07", "2026-01-01");
  expect(screen.getByRole("alert")).toHaveTextContent("must not be after");
  expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onChange).not.toHaveBeenCalled();
});
