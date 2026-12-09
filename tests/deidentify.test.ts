import { describe, expect, it } from "vitest";
import {
  DeidLeakError, UnresolvedFlagsError, deidentify, finalise, findLeaks, reidentify, suggestLabel, type VaultEntity,
} from "@/lib/privacy/deidentify";
import { deidentifyTranscript, finaliseTranscript } from "@/lib/privacy/transcript";

const vault: VaultEntity[] = [
  { kind: "person", value: "Thandi Nkosi", aliases: [], label: "Coachee A" },
  { kind: "person", value: "Anna van Rooyen", aliases: ["AvR"], label: "Sponsor B" },
  { kind: "person", value: "Sipho Dlamini", aliases: [], label: "Team member 1" },
  { kind: "organisation", value: "Meridian Foods", aliases: ["Meridian"], label: "Company X" },
  { kind: "place", value: "Dubai", aliases: [], label: "Place 1" },
];

describe("de-identification: replacing known identifiers", () => {
  it("replaces full names, first names and surnames", () => {
    const d = deidentify("Thandi Nkosi spoke. Later Thandi and Nkosi agreed.", vault);
    expect(d.text).toBe("Coachee A spoke. Later Coachee A and Coachee A agreed.");
  });
  it("replaces aliases and organisations", () => {
    const d = deidentify("AvR runs Meridian Foods in Dubai.", vault);
    expect(d.text).toBe("Sponsor B runs Company X in Place 1.");
  });
  it("keeps possessives readable", () => {
    expect(deidentify("Sipho's team and Anna's view", vault).text).toBe("Team member 1's team and Sponsor B's view");
  });
  it("is case-insensitive and respects word boundaries", () => {
    expect(deidentify("MERIDIAN and dubai, but Dubaian is a word", vault).text).toBe("Company X and Place 1, but Dubaian is a word");
  });
  it("does not turn everyday words into aliases", () => {
    const v: VaultEntity[] = [{ kind: "person", value: "Will Rose", aliases: [], label: "Person 1" }];
    // "will" and "rose" are everyday words, so only the full name is replaced automatically.
    expect(deidentify("She will say Will Rose is here and the sun rose.", v).text).toBe("She will say Person 1 is here and the sun rose.");
  });
  it("replaces emails, phone numbers, links and ID numbers automatically", () => {
    const d = deidentify("Mail thandi@meridian.co.za or call +971 50 123 4567, see https://x.example/a, id 784-1990-1234567-1", vault);
    expect(d.text).not.toMatch(/@|\+971|https|784-/);
    expect(d.text).toContain("[email]");
    expect(d.text).toContain("[phone]");
    expect(d.text).toContain("[link]");
    expect(d.text).toContain("[id number]");
  });
  it("counts replacements per label", () => {
    const d = deidentify("Thandi met Thandi", vault);
    expect(d.replacements).toEqual([{ label: "Coachee A", count: 2 }]);
  });
});

describe("de-identification: uncertain text is flagged for the coach", () => {
  it("flags unknown capitalised names in mid-sentence", () => {
    const d = deidentify("I spoke to Pieter Botha about the budget.", vault);
    expect(d.flags.map((f) => f.snippet)).toEqual(["Pieter Botha"]);
    expect(d.flags[0]!.reason).toBe("possible_name");
  });
  it("does not flag sentence starts, days, months or known entities", () => {
    const d = deidentify("Honestly, it was Monday in March. Thandi agreed.", vault);
    expect(d.flags).toEqual([]);
  });
  it("flags long numbers that might be identifiers", () => {
    expect(deidentify("The account is 55512", vault).flags[0]?.reason).toBe("possible_number");
  });
  it("blocks finalise until every flag is resolved", () => {
    const d = deidentify("I spoke to Pieter Botha yesterday.", vault);
    expect(() => finalise(d, vault)).toThrow(UnresolvedFlagsError);
  });
  it("lets the coach keep or redact a flagged item", () => {
    const d = deidentify("I spoke to Pieter Botha yesterday.", vault);
    expect(finalise(d, vault, [{ flagIndex: 0, action: "redact" }])).toBe("I spoke to [redacted] yesterday.");
    expect(finalise(d, vault, [{ flagIndex: 0, action: "safe" }])).toBe("I spoke to Pieter Botha yesterday.");
  });
  it("puts flag positions in the output text, even after earlier replacements", () => {
    const d = deidentify("Thandi Nkosi told Pieter Botha.", vault);
    const f = d.flags[0]!;
    expect(d.text.slice(f.start, f.end)).toBe("Pieter Botha");
  });
});

describe("de-identification: last line of defence", () => {
  it("finds a real value that is still in the text", () => {
    expect(findLeaks("Sipho left", vault)).toEqual(["Team member 1"]);
  });
  it("refuses to finalise if a known identifier survives (e.g. kept as 'safe' by mistake)", () => {
    // A flagged span that happens to contain a vault term cannot be waved through.
    const draft = { text: "Call Sipho now", flags: [], replacements: [], total: 0 };
    expect(() => finalise(draft, vault)).toThrow(DeidLeakError);
  });
  it("round-trips through reidentify for display to the coach", () => {
    const original = "Thandi Nkosi told Anna van Rooyen about Meridian Foods in Dubai.";
    const safe = finalise(deidentify(original, vault), vault);
    expect(reidentify(safe, vault)).toBe(original);
  });
  it("shows the full stored name when a short form was used (one label covers every variant)", () => {
    const safe = finalise(deidentify("Thandi told AvR.", vault), vault);
    expect(reidentify(safe, vault)).toBe("Thandi Nkosi told Anna van Rooyen.");
  });
});

describe("labels", () => {
  it("suggests the next free neutral label", () => {
    expect(suggestLabel("organisation", ["Company X"])).toBe("Company Y");
    expect(suggestLabel("person", ["Person 1", "Person 2"])).toBe("Person 3");
    expect(suggestLabel("place", [])).toBe("Place 1");
  });
});

describe("transcripts", () => {
  it("de-identifies every segment and builds one safe text block", () => {
    const draft = deidentifyTranscript(
      [
        { speaker: "coach", startSec: 0, text: "How did it go at Meridian Foods?" },
        { speaker: "coachee", startSec: 65, text: "Sipho stopped asking." },
      ],
      vault,
    );
    const { text, segments } = finaliseTranscript(draft, vault);
    expect(text).toBe("[00:00] Coach: How did it go at Company X?\n[01:05] Coachee: Team member 1 stopped asking.");
    expect(segments).toHaveLength(2);
    expect(findLeaks(text, vault)).toEqual([]);
  });
});
