process.env.TEST_DB = "1";
process.env.PORT = process.env.SANDBOX_PORT || "4318";
delete process.env.DATABASE_URL;
delete process.env.OPENAI_API_KEY;
await import("../src/server.js");
