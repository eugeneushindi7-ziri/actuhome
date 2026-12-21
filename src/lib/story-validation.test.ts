import { describe, expect, it } from "vitest";
import { validateNewStory } from "./story-validation";

const validStory = {
  agencyId: "agency-1",
  mediaUrl: "https://example.com/story.jpg",
  caption: "Visite du bien",
};

describe("story creation validation", () => {
  it("accepts HTTPS media and supplies optional defaults", () => {
    expect(validateNewStory(validStory)).toEqual({
      ok: true,
      value: {
        ...validStory,
        mediaType: "image",
        tag: "Visite rapide",
      },
    });
  });

  it("accepts compressed inline images but requires HTTPS for video", () => {
    expect(
      validateNewStory({
        ...validStory,
        mediaUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
      }).ok
    ).toBe(true);
    expect(
      validateNewStory({
        ...validStory,
        mediaType: "video",
        mediaUrl: "data:video/mp4;base64,AAAA",
      }).ok
    ).toBe(false);
  });

  it.each([
    [{ ...validStory, mediaUrl: "javascript:alert(1)" }],
    [{ ...validStory, caption: "x".repeat(221) }],
    [{ ...validStory, agencyId: "x".repeat(101) }],
    [{ ...validStory, tag: "unknown" }],
    [{ ...validStory, mediaType: "audio" }],
    [null],
  ])("rejects malformed or unsafe story input", (input) => {
    expect(validateNewStory(input).ok).toBe(false);
  });
});
