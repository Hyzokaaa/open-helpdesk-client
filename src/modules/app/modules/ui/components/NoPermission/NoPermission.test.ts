import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import NoPermission from "./NoPermission";

describe("NoPermission", () => {
  it("says what the person may not see", () => {
    expect(renderToStaticMarkup(createElement(NoPermission, { message: "You don't have permission to view the reports" })))
      .toContain("You don&#x27;t have permission to view the reports");
  });
});
