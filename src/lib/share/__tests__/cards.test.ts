import { describe, expect, it } from "vitest";
import { cardFileName, cardText } from "../cards";

const level1 = {
  id: "KR-50",
  name: "제주특별자치도",
  bounds: [
    [0, 0],
    [1, 1],
  ] as [[number, number], [number, number]],
};

describe("cardText", () => {
  it("내 지도 카드는 채운 수와 비율을 보여준다", () => {
    const t = cardText({ kind: "map", completedLevel1: 1 }, 37, 250);
    expect(t.title).toBe("37곳");
    expect(t.sub).toBe(
      "250곳 중 14.8%를 내 사진으로 채웠어요 · 완성한 시/도 1곳",
    );
  });

  it("시/도 카드는 완성 여부에 따라 문구가 다르다", () => {
    expect(
      cardText({ kind: "level1", level1, visited: 2, total: 2 }, 0, 250),
    ).toMatchObject({
      kicker: "시/도 완성",
      sub: "2곳을 모두 내 사진으로 채웠어요",
    });
    expect(
      cardText({ kind: "level1", level1, visited: 1, total: 2 }, 0, 250).sub,
    ).toBe("2곳 중 1곳 · 1곳 남았어요");
  });
});

describe("cardFileName", () => {
  it("종류와 형식이 이름에 들어간다", () => {
    expect(cardFileName({ kind: "map", completedLevel1: 0 }, "story")).toBe(
      "mapic-my-map-story.png",
    );
  });
});
