import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach } from "vitest";
import { AutoComplete } from "./AutoComplete";
import * as retailersApi from "../../api/retailers";

vi.mock("../../api/retailers");

const mockSearchRetailers = vi.mocked(retailersApi.searchRetailers);

describe("AutoComplete", () => {
  beforeEach(() => {
    mockSearchRetailers.mockResolvedValue([]);
  });

  it("renders search input", () => {
    render(<AutoComplete />);
    expect(
      screen.getByPlaceholderText("Search for a retailer..."),
    ).toBeInTheDocument();
  });

  it("calls searchRetailers on input change", async () => {
    render(<AutoComplete />);
    await userEvent.type(
      screen.getByPlaceholderText("Search for a retailer..."),
      "zara",
    );
    expect(mockSearchRetailers).toHaveBeenCalledWith("zara");
  });

  it("renders retailer name and type badge from results", async () => {
    mockSearchRetailers.mockResolvedValue([
      { id: 1, name: "Zara", retailerType: "monobrand" },
      { id: 2, name: "ASOS", retailerType: "multibrand" },
    ]);

    render(<AutoComplete />);
    await userEvent.type(
      screen.getByPlaceholderText("Search for a retailer..."),
      "a",
    );

    await waitFor(() => {
      expect(screen.getByText("Zara")).toBeInTheDocument();
      expect(screen.getByText("monobrand")).toBeInTheDocument();
      expect(screen.getByText("ASOS")).toBeInTheDocument();
      expect(screen.getByText("multibrand")).toBeInTheDocument();
    });
  });

  it("shows no suggestions when API returns empty array", async () => {
    mockSearchRetailers.mockResolvedValue([]);
    render(<AutoComplete />);
    await userEvent.type(
      screen.getByPlaceholderText("Search for a retailer..."),
      "xyz",
    );
    await waitFor(() => {
      expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    });
  });
});
