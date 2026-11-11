import mongoose from "mongoose";
import app from "./app.js";
import { authMongoClient } from "./auth.js";
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT || 5000);

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required");
  }

  // Better Auth uses the native client. Application models use the Mongoose connection.
  await authMongoClient.connect();
  await mongoose.connect(process.env.MONGODB_URI);

  // Swagger UI is a development dependency and is omitted from the production image.
  if (process.env.NODE_ENV !== "production") {
    const { default: swaggerUi } = await import("swagger-ui-express");
    const specPath = fileURLToPath(new URL("./openapi.yaml", import.meta.url));

    app.get("/openapi.yaml", (_req, res) => {
      res.type("application/yaml").sendFile(specPath);
    });

    app.use(
      "/docs",
      swaggerUi.serve,
      swaggerUi.setup(null, {
        swaggerOptions: { url: "/openapi.yaml" },
      })
    );
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`API listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error("API startup failed:", error.message);
  process.exit(1);
});