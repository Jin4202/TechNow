import { describe, expect, it } from "vitest";

import { mergeByParagraphNumber } from "@/pipeline/translate/translate-article";

/**
 * 번역 문단 번호로 구조 되살리기 (D-64).
 *
 * 2026-12-11: 원문 3문단을 4문단으로 나눈 번역이 두 번 다 문단 수 검사에 걸렸다.
 * 번호가 같으면 이어 붙여 원문 구조로 돌린다. 빠진 번호는 채우지 않는다.
 */
describe("mergeByParagraphNumber", () => {
  it("한 문단을 둘로 나눠도 같은 번호면 하나로 잇는다", () => {
    const merged = mergeByParagraphNumber([
      { n: 1, text: "첫 문단입니다." },
      { n: 2, text: "둘째 문단 앞부분입니다." },
      { n: 2, text: "둘째 문단 뒷부분입니다." },
      { n: 3, text: "셋째 문단입니다." },
    ]);

    expect(merged).toEqual([
      "첫 문단입니다.",
      "둘째 문단 앞부분입니다. 둘째 문단 뒷부분입니다.",
      "셋째 문단입니다.",
    ]);
  });

  it("번호 순으로 놓는다", () => {
    expect(
      mergeByParagraphNumber([
        { n: 2, text: "둘" },
        { n: 1, text: "하나" },
      ]),
    ).toEqual(["하나", "둘"]);
  });

  it("빠진 번호는 채우지 않는다 — 문단 수 검사가 잡아야 한다", () => {
    expect(
      mergeByParagraphNumber([
        { n: 1, text: "하나" },
        { n: 3, text: "셋" },
      ]),
    ).toHaveLength(2);
  });

  it("빈 문단은 버린다", () => {
    expect(
      mergeByParagraphNumber([
        { n: 1, text: "  " },
        { n: 1, text: "하나" },
      ]),
    ).toEqual(["하나"]);
  });
});
