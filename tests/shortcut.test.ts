import { it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShortcutSettings } from "../src/components/ShortcutSettings";
it("only links to an explicitly configured iCloud shortcut and renders no credential", () => {
  const render = () =>
    renderToStaticMarkup(
      createElement(ShortcutSettings, { store: {} as never }),
    );
  try {
    vi.stubEnv("VITE_SHORTCUT_ID", undefined);
    expect(render()).toContain(
      "https://www.icloud.com/shortcuts/9f7a3f7426de41ea94e1abd98471a889",
    );
    expect(render()).toContain("Authorization");
    expect(render()).toContain("Hazel status 2");
    for (const bad of ["", "https://example.org", "hz_" + "a".repeat(64)]) {
      vi.stubEnv("VITE_SHORTCUT_ID", bad);
      expect(render()).not.toContain("icloud.com");
    }
    const id = "ab".repeat(16);
    vi.stubEnv("VITE_SHORTCUT_ID", id);
    expect(render()).toContain(
      'href="https://www.icloud.com/shortcuts/' + id + '"',
    );
    expect(render()).not.toContain("Bearer ");
  } finally {
    vi.unstubAllEnvs();
  }
});
