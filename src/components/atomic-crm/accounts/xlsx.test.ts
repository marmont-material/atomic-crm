import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildXlsx } from "./xlsx";

describe("buildXlsx", () => {
  it("writes a workbook whose sheet holds the header, rows and footer", () => {
    // Arrange
    const spec = {
      name: "Sheet1",
      header: ["Customers", "Status"],
      rows: [
        ["Marks & Spencer", "In contact"],
        ["Lob'e", ""],
      ],
      footer: "DIRECT = supplier handles the account",
      widths: [32, 18],
    };

    // Act
    const files = unzipSync(buildXlsx(spec));

    // Assert
    expect(Object.keys(files)).toContain("xl/workbook.xml");
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1">');
    expect(sheet).toContain("Marks &amp; Spencer");
    expect(sheet).toContain(
      '<c r="A3" t="inlineStr"><is><t xml:space="preserve">Lob\'e</t>',
    );
    expect(sheet).not.toContain('r="B3"');
    expect(sheet).toContain("DIRECT = supplier handles the account");
    expect(sheet).toContain('width="32"');
  });
});
