import { describe, expect, it } from "vitest";
import { COMMON_QUALITIES, parseChord, parseNashvilleInput, QUALITY_FAMILY, commonQualitiesByFamily } from "@/lib/music/chords";

describe("parseChord — Phase 1.5 extended qualities", () => {
  it("parses power chord", () => {
    expect(parseChord("C5")?.quality).toBe("5");
  });
  it("parses altered dominants", () => {
    expect(parseChord("G7alt")?.quality).toBe("7alt");
    expect(parseChord("D7#5")?.quality).toBe("7#5");
    expect(parseChord("D7b9")?.quality).toBe("7b9");
    expect(parseChord("D7#9")?.quality).toBe("7#9");
  });
  it("parses extended majors and minors", () => {
    expect(parseChord("Fmaj11")?.quality).toBe("maj11");
    expect(parseChord("Fmaj13")?.quality).toBe("maj13");
    expect(parseChord("Bm11")?.quality).toBe("min11");
    expect(parseChord("Bm13")?.quality).toBe("min13");
    expect(parseChord("FM11")?.quality).toBe("maj11");
    expect(parseChord("FM13")?.quality).toBe("maj13");
  });
  it("parses add11 and 6/9", () => {
    expect(parseChord("Aadd11")?.quality).toBe("add11");
    expect(parseChord("C6/9")?.quality).toBe("6/9");
  });
});

describe("parseChord — regression guards (ordering invariant)", () => {
  it("does not let new entries shadow short prefixes", () => {
    expect(parseChord("C")?.quality).toBe("maj");
    expect(parseChord("Cm")?.quality).toBe("min");
    expect(parseChord("C7")?.quality).toBe("7");
    expect(parseChord("C9")?.quality).toBe("9");
    expect(parseChord("C6")?.quality).toBe("6");
    expect(parseChord("Cmaj7")?.quality).toBe("maj7");
    expect(parseChord("Cmaj9")?.quality).toBe("maj9");
    expect(parseChord("Cm7")?.quality).toBe("min7");
    expect(parseChord("Cm9")?.quality).toBe("min9");
    expect(parseChord("Cadd9")?.quality).toBe("add9");
    expect(parseChord("Cdim")?.quality).toBe("dim");
    expect(parseChord("Cdim7")?.quality).toBe("dim7");
    expect(parseChord("Csus2")?.quality).toBe("sus2");
    expect(parseChord("Csus4")?.quality).toBe("sus4");
    expect(parseChord("Csus")?.quality).toBe("sus4");
    expect(parseChord("CmMaj7")?.quality).toBe("minMaj7");
    expect(parseChord("Cm7b5")?.quality).toBe("m7b5");
    expect(parseChord("Caug")?.quality).toBe("aug");
  });
  it("preserves slash-bass parsing alongside extended qualities", () => {
    const c = parseChord("Fmaj13/A");
    expect(c?.quality).toBe("maj13");
    expect(c?.bass).toBe("A");
  });
});

describe("COMMON_QUALITIES — picker vocabulary", () => {
  it("every entry has a known family", () => {
    for (const q of COMMON_QUALITIES) {
      expect(QUALITY_FAMILY[q]).toBeDefined();
    }
  });
  it("groups partition the array exactly", () => {
    const grouped = commonQualitiesByFamily().flatMap((g) => g.qualities);
    expect(grouped.sort()).toEqual([...COMMON_QUALITIES].sort());
  });
  it("first family is Major (ordering invariant)", () => {
    expect(commonQualitiesByFamily()[0].family).toBe("major");
  });
});

describe("Nashville numbers with a chord suffix", () => {
  const n = (s: string) => parseNashvilleInput(s, "C", "maj")?.map((c) => `${c.display}:${c.quality}`) ?? null;
  it("2m7 is the minor 7th on degree 2, 5M9 the major 9th on degree 5", () => {
    expect(n("2m7")).toEqual(["Dm7:min7"]);
    expect(n("5M9")).toEqual(["Gmaj9:maj9"]);
  });
  it("overrides the scale's quality and mixes with plain degrees", () => {
    expect(n("2 5 1M7")).toEqual(["Dm:min", "G:maj", "Cmaj7:maj7"]);
    expect(n("4sus2 5 7 6m9")).toEqual(["Fsus2:sus2", "G:maj", "Bdim:dim", "Am9:min9"]);
    expect(n("1 5 6m 4")).toEqual(["C:maj", "G:maj", "Am:min", "F:maj"]);
  });
  it("accepts x.5 with a suffix and keeps plain number runs working", () => {
    expect(n("1.5dim7")).toEqual(["C#dim7:dim7"]);
    expect(n("251")).toEqual(["Dm:min", "G:maj", "C:maj"]);
  });
  it("rejects unknown suffixes and out-of-range degrees", () => {
    expect(n("2zz")).toBeNull();
    expect(n("8m7")).toBeNull();
  });
});
