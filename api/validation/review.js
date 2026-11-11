export function validateReviewFields(body, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body" };
  }

  const allowedFields = ["rating", "text", "annotations"];
  const keys = Object.keys(body);

  if (keys.some((key) => !allowedFields.includes(key))) {
    return { error: "Unexpected review fields" };
  }

  if (partial && keys.length === 0) {
    return { error: "Provide at least one review field" };
  }

  const value = {};
  const has = (field) => Object.hasOwn(body, field);

  if (!partial || has("rating")) {
    const { rating } = body;

    if (
      typeof rating !== "number" ||
      !Number.isFinite(rating) ||
      rating < 1 ||
      rating > 5 ||
      !Number.isInteger(rating * 4)
    ) {
      return {
        error: "Rating must be 1-5 in quarter-star increments",
      };
    }

    value.rating = rating;
  }

  if (!partial || has("text")) {
    if (
      typeof body.text !== "string" ||
      !body.text.trim() ||
      body.text.trim().length > 5000
    ) {
      return {
        error: "Review text must contain 1-5000 characters",
      };
    }

    value.text = body.text.trim();
  }

  // On creation, omitted annotations default to empty. On PATCH, omission preserves them.
  if (!partial || has("annotations")) {
    const annotations = has("annotations") ? body.annotations : [];

    if (
      !Array.isArray(annotations) ||
      annotations.length > 10 ||
      annotations.some(
        (annotation) =>
          !annotation ||
          typeof annotation !== "object" ||
          Array.isArray(annotation) ||
          Object.keys(annotation).some(
            (key) => !["excerpt", "text"].includes(key)
          ) ||
          typeof annotation.excerpt !== "string" ||
          !annotation.excerpt.trim() ||
          annotation.excerpt.trim().length > 300 ||
          typeof annotation.text !== "string" ||
          !annotation.text.trim() ||
          annotation.text.trim().length > 1000
      )
    ) {
      return { error: "Invalid annotations" };
    }

    value.annotations = annotations.map((annotation) => ({
      excerpt: annotation.excerpt.trim(),
      text: annotation.text.trim(),
    }));
  }

  return { value };
}