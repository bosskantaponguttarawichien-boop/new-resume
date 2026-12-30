import { describe, expect, it } from "vitest";
import { resumeSchema } from "@/lib/resume";
import { splitContact, splitList, splitName, themeContent } from "@/lib/theme-content";
import en from "../../samples/resume-en.json";

describe("theme content", () => {
  it("tells the parts of the contact line apart", () => {
    const parts = splitContact("Bangkok | 081-000-0000 | me@example.com | linkedin.com/in/me");
    expect(parts.map((part) => part.kind)).toEqual(["place", "phone", "email", "web"]);
  });

  it("keeps links in the contact line", () => {
    const link = { text: "GitHub", href: "https://github.com/me" };
    expect(splitContact([{ text: "Bangkok | " }, link])).toEqual([
      { kind: "place", index: 0, text: [{ text: "Bangkok" }] },
      { kind: "web", index: 1, text: [link] },
    ]);
  });

  it("splits lists, but not inside brackets", () => {
    expect(splitList("React, Swift (UIKit, SwiftUI), SQL")).toEqual(["React", "Swift (UIKit, SwiftUI)", "SQL"]);
    expect(splitList("One thing")).toBeNull();
  });

  it("splits names, also with one or three words", () => {
    expect(splitName("Ann Marie Lee")).toEqual(["Ann", "Marie Lee"]);
    expect(splitName("Ann")).toEqual(["", "Ann"]);
  });

  it("gives each skill a line, unless there are many", () => {
    const resume = resumeSchema.parse(en);
    expect(themeContent(resume).listed).toBe(true);
    const skills = resume.sections.find((section) => section.type === "labels")!;
    if (skills.type === "labels") skills.items.push(...skills.items);
    expect(themeContent(resume).listed).toBe(false);
  });

  it("puts every visible section somewhere", () => {
    const resume = resumeSchema.parse(en);
    resume.sections[3].hidden = true;
    const { summary, side, main } = themeContent(resume);
    expect(summary?.heading).toBe("Summary");
    expect(side.filter((b) => b.kind === "section").map((b) => b.id)).toEqual(["skills"]);
    expect(main[0].id).toBe("experience");
  });
});
