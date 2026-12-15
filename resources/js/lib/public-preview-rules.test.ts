import { expect, it } from "vitest";
import { previewResult } from "./public-preview-rules";

const lesson = { id: "preview", title: "Preview", lesson_type: "video", video_url: "https://www.youtube.com/watch?v=Qfn8ctVm4lU", body: "Preview content" };

it("returns the requested free lesson video without an account or enrollment", () => {
  expect(previewResult([lesson], "preview")?.video_url).toBe(lesson.video_url);
});
it("does not return content when the database denies a locked or unpublished lesson", () => {
  expect(previewResult([], "locked")).toBeNull();
});
it("never substitutes another lesson for the requested lesson", () => {
  expect(previewResult([lesson], "locked")).toBeNull();
});
it("projects preview content without quiz answers or private attachments", () => {
  expect(previewResult([{ ...lesson, attachment_url: "private", correct_index: 2 } as typeof lesson], "preview")).toEqual(lesson);
});