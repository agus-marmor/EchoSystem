import { describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import StarRating from "./StarRating";

describe("five star rating", () => {
  test("selects a whole number rating", () => {
    const onChange = vi.fn();
    render(<StarRating value={3} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "5 stars" }));

    expect(onChange).toHaveBeenCalledWith(5);
    expect(screen.getAllByRole("button")).toHaveLength(5);
  });

  test("displays a read-only rating without buttons", () => {
    render(<StarRating value={4} />);

    expect(screen.getByRole("img", { name: "Rating: 4 out of 5 stars" })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
