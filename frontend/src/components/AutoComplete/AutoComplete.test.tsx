import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { AutoComplete } from "./AutoComplete";
import * as retailersApi from "../../api/retailers";

vi.mock("../../api/retailers");

const mockSearchRetailers = vi.mocked(retailersApi.searchRetailers);
const DEBOUNCE_MS = 200;

function searchInput() {
  return screen.getByPlaceholderText("Search for a retailer...");
}

async function changeQueryAndDebounce(value: string) {
  fireEvent.change(searchInput(), { target: { value } });
  await act(async () => {
    vi.advanceTimersByTime(DEBOUNCE_MS);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe("AutoComplete", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSearchRetailers.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders search input", () => {
    render(<AutoComplete />);
    expect(searchInput()).toBeInTheDocument();
  });

  it("calls searchRetailers on input change after debounce", async () => {
    render(<AutoComplete />);
    await changeQueryAndDebounce("zara");
    expect(mockSearchRetailers).toHaveBeenCalledWith(
      "zara",
      expect.any(AbortSignal),
    );
  });

  it("renders retailer name and type badge from results", async () => {
    mockSearchRetailers.mockResolvedValue([
      { id: 1, name: "Zara", retailerType: "monobrand" },
      { id: 2, name: "ASOS", retailerType: "multibrand" },
    ]);

    render(<AutoComplete />);
    await changeQueryAndDebounce("a");

    expect(screen.getByText("Zara")).toBeInTheDocument();
    expect(screen.getByText("monobrand")).toBeInTheDocument();
    expect(screen.getByText("ASOS")).toBeInTheDocument();
    expect(screen.getByText("multibrand")).toBeInTheDocument();
  });

  it("shows no suggestions when API returns empty array", async () => {
    mockSearchRetailers.mockResolvedValue([]);
    render(<AutoComplete />);
    await changeQueryAndDebounce("xyz");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("shows an error message when search fails", async () => {
    mockSearchRetailers.mockRejectedValue(new Error("Search failed: 500"));
    render(<AutoComplete />);
    await changeQueryAndDebounce("zara");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Search failed. Please try again.",
    );
  });
});
