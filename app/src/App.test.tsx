import React from "react";
import { render, screen } from "@testing-library/react";
import App from "./App";

test("приложение открывается на списке игр", () => {
  render(<App />);
  expect(screen.getByText("Территории")).toBeInTheDocument();
});