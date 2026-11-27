const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyError } = require("./errorClassification");

test("classifies database connectivity and schema errors without exposing messages", () => {
  assert.deepEqual(classifyError({ code: "P1001", message: "private connection text" }), { kind: "database_connection_failure", code: "P1001" });
  assert.deepEqual(classifyError({ code: "P2021", message: "private table detail" }), { kind: "database_schema_mismatch", code: "P2021" });
  assert.deepEqual(classifyError({ name: "PrismaClientInitializationError" }), { kind: "database_connection_failure", code: null });
  assert.deepEqual(classifyError(new Error("unexpected private text")), { kind: "application_failure", code: null });
});
