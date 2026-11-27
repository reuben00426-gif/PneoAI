function classifyError(error) {
  const code = typeof error?.code === "string" && /^P\d{4}$/.test(error.code) ? error.code : null;
  if (["P1000", "P1001", "P1002", "P1017"].includes(code) || error?.name === "PrismaClientInitializationError") {
    return { kind: "database_connection_failure", code };
  }
  if (["P2021", "P2022"].includes(code)) {
    return { kind: "database_schema_mismatch", code };
  }
  if (code) return { kind: "prisma_request_failure", code };
  return { kind: "application_failure", code: null };
}

module.exports = { classifyError };
