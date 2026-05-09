module.exports = {
  apps: [
    {
      name: "bangla-voice-api",
      script: "apps/api/src/server.js",
      instances: "max",
      exec_mode: "cluster",
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 4000
      },
      env_production: {
        NODE_ENV: "production"
      },
      log_file: "logs/api-combined.log",
      out_file: "logs/api-out.log",
      error_file: "logs/api-error.log",
      merge_logs: true,
      max_restarts: 10,
      min_uptime: "10s",
      restart_delay: 5000
    },
    {
      name: "bangla-voice-orchestrator",
      script: "apps/orchestrator/src/server.js",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 4001
      },
      log_file: "logs/orchestrator-combined.log",
      out_file: "logs/orchestrator-out.log",
      error_file: "logs/orchestrator-error.log",
      merge_logs: true,
      max_restarts: 10,
      min_uptime: "10s",
      restart_delay: 5000
    }
  ]
};
