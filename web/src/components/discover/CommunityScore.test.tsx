import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import CommunityScore from "./CommunityScore";

describe("community score", () => {
  test("labels tracks with no reviews as undiscovered", () => {
    render(<CommunityScore rating={{ count: 0, average: null, score: null }} />);
    expect(screen.getByText(/not discovered yet/i)).toBeInTheDocument();
  });

  test("shows a percentage and review count for rated songs", () => {
    render(<CommunityScore rating={{ count: 3, average: 4.5, score: 90 }} />);
    expect(screen.getByText("★ 90%")).toBeInTheDocument();
    expect(screen.getByText(/3 reviews/i)).toBeInTheDocument();
  });
});
