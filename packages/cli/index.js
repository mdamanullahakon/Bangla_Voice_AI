#!/usr/bin/env node

import { Command } from "commander";
import inquirer from "inquirer";
import { createRequire } from "module";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "fs";
import { execSync } from "child_process";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const program = new Command();

program
  .name("bvai")
  .description("CLI tool for Bangla Voice AI Platform")
  .version("0.1.0");

program
  .command("init")
  .description("Initialize a new Bangla Voice AI project")
  .action(async () => {
    console.log("Initializing Bangla Voice AI project...");

    const answers = await inquirer.prompt([
      { type: "input", name: "projectName", message: "Project name:", default: "my-voice-ai" },
      { type: "input", name: "databaseUrl", message: "Database URL:", default: "postgresql://postgres:postgres@localhost:5432/bangla_voice_ai" },
      { type: "password", name: "openaiKey", message: "OpenAI API key:" },
      { type: "password", name: "deepgramKey", message: "Deepgram API key:" },
      { type: "password", name: "elevenlabsKey", message: "ElevenLabs API key:" }
    ]);

    const envContent = `PORT=4000
DATABASE_URL=${answers.databaseUrl}
JWT_SECRET=${generateSecret()}
INTERNAL_API_KEY=${generateSecret()}
OPENAI_API_KEY=${answers.openaiKey}
DEEPGRAM_API_KEY=${answers.deepgramKey}
ELEVENLABS_API_KEY=${answers.elevenlabsKey}
DEFAULT_LLM_MODEL=gpt-4o-mini
DEFAULT_LANGUAGE=bn-BD`;

    mkdirSync(answers.projectName, { recursive: true });
    writeFileSync(resolve(answers.projectName, ".env"), envContent);

    console.log(`Project "${answers.projectName}" initialized.`);
    console.log(`Run 'cd ${answers.projectName}' and 'docker compose up -d' to start.`);
  });

program
  .command("create-agent")
  .description("Create a new voice agent")
  .option("--name <name>", "Agent name")
  .option("--language <language>", "Language code", "bn-BD")
  .option("--model <model>", "LLM model", "gpt-4o-mini")
  .option("--api-key <key>", "API key for authentication")
  .option("--api-base <url>", "API base URL", "http://localhost:4000")
  .action(async (options) => {
    const answers = options.name
      ? options
      : await inquirer.prompt([
          { type: "input", name: "name", message: "Agent name:", default: "Support Agent" },
          { type: "input", name: "language", message: "Language:", default: "bn-BD" },
          { type: "input", name: "model", message: "LLM model:", default: "gpt-4o-mini" },
          { type: "password", name: "apiKey", message: "API key:" },
          { type: "input", name: "apiBase", message: "API base URL:", default: "http://localhost:4000" }
        ]);

    try {
      const response = await fetch(`${answers.apiBase}/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": answers.apiKey
        },
        body: JSON.stringify({
          name: answers.name,
          language: answers.language,
          model: answers.model
        })
      });

      if (!response.ok) {
        const error = await response.json();
        console.error("Error:", error.error);
        process.exit(1);
      }

      const agent = await response.json();
      console.log(`Agent created: ${agent.name} (${agent.id})`);
    } catch (err) {
      console.error("Failed to create agent:", err.message);
      process.exit(1);
    }
  });

program
  .command("test-call")
  .description("Make a test outbound call")
  .option("--to <number>", "Destination phone number")
  .option("--agent <id>", "Agent ID")
  .option("--api-key <key>", "API key for authentication")
  .option("--api-base <url>", "API base URL", "http://localhost:4000")
  .action(async (options) => {
    const answers = options.to
      ? options
      : await inquirer.prompt([
          { type: "input", name: "to", message: "Phone number:" },
          { type: "input", name: "agentId", message: "Agent ID:" },
          { type: "password", name: "apiKey", message: "API key:" },
          { type: "input", name: "apiBase", message: "API base URL:", default: "http://localhost:4000" }
        ]);

    try {
      console.log("Initiating test call...");
      const response = await fetch(`${answers.apiBase}/v1/calls/outbound`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": answers.apiKey
        },
        body: JSON.stringify({
          toNumber: answers.to,
          agentId: answers.agentId
        })
      });

      if (!response.ok) {
        const error = await response.json();
        console.error("Error:", error.error);
        process.exit(1);
      }

      const call = await response.json();
      console.log(`Call initiated: ${call.id}`);
      console.log(`Status: ${call.status}`);
    } catch (err) {
      console.error("Failed to make test call:", err.message);
      process.exit(1);
    }
  });

program
  .command("generate-api-key")
  .description("Generate a new API key")
  .action(async () => {
    const key = `bvai_${generateSecret(32)}`;
    console.log(`Generated API key: ${key}`);
    console.log("Add this to your environment variables or tenant settings.");
  });

program
  .command("health")
  .description("Check platform health")
  .option("--api-base <url>", "API base URL", "http://localhost:4000")
  .action(async (options) => {
    try {
      const response = await fetch(`${options.apiBase}/health`);
      const health = await response.json();
      console.log("Service:", health.service);
      console.log("Status:", health.ok ? "Healthy" : "Unhealthy");
      console.log("Database:", health.database.mode);
      console.log("Providers:");
      for (const [provider, status] of Object.entries(health.providers || {})) {
        console.log(`  ${provider}: ${status}`);
      }
    } catch (err) {
      console.error("Health check failed:", err.message);
      process.exit(1);
    }
  });

program
  .command("migrate-db")
  .description("Run database migrations")
  .option("--database-url <url>", "Database URL")
  .action(async (options) => {
    const dbUrl = options.databaseUrl || process.env.DATABASE_URL;

    if (!dbUrl) {
      console.error("DATABASE_URL not set. Use --database-url or set env var.");
      process.exit(1);
    }

    const schemaPath = resolve(__dirname, "../../apps/api/db/schema.sql");

    if (!existsSync(schemaPath)) {
      console.error("Schema file not found at:", schemaPath);
      process.exit(1);
    }

    console.log("Running database migrations...");

    try {
      const psqlCmd = `psql "${dbUrl}" -f "${schemaPath}"`;
      execSync(psqlCmd, { stdio: "inherit" });
      console.log("Migrations completed successfully.");
    } catch (err) {
      console.error("Migration failed:", err.message);
      process.exit(1);
    }
  });

program
  .command("deploy")
  .description("Deploy to production")
  .option("--env <environment>", "Environment", "production")
  .option("--target <target>", "Deployment target", "docker")
  .action(async (options) => {
    console.log(`Deploying to ${options.env} using ${options.target}...`);

    if (options.target === "docker") {
      try {
        execSync("docker compose -f deploy/docker-compose.prod.yml up -d --build", {
          stdio: "inherit"
        });
        console.log("Deployment successful.");
      } catch (err) {
        console.error("Deployment failed:", err.message);
        process.exit(1);
      }
    } else if (options.target === "pm2") {
      try {
        execSync("pm2 start deploy/ecosystem.config.js --env production", {
          stdio: "inherit"
        });
        console.log("PM2 deployment successful.");
      } catch (err) {
        console.error("PM2 deployment failed:", err.message);
        process.exit(1);
      }
    }
  });

program.parse();

function generateSecret(length = 48) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}
